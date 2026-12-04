// A room on the server (M2 combat mode spec V-1..V-8, B-1..B-6, T-1..T-3,
// D13-D24; plan section 4, P16): the model, its running battle, the result
// time, the trainings, the admin's handover and the empty-room close, on the
// server's timers. Socket-free: F3 connects sockets to it through its
// listeners and methods, F4 stores what it reports.
//
// The phase: `waiting` (the room screen), `running` (a battle on), `result`
// (its result table, for `resultMs`), then `waiting` again (D23).

import { botName } from "@geometrix/protocol";
import {
  DEFAULT_PRESETS,
  DNAS,
  presetGambits,
  type BattleLog,
  type Dna,
} from "@geometrix/battle";
import type {
  BattleInputCommand,
  RoomCommand as ProtocolCommand,
  RoomPhase,
  RoomResultMessage,
  RoomView,
} from "@geometrix/protocol";
import { battleHash } from "../hash.ts";
import type { Timers } from "../loop.ts";
import type { RoomArena } from "./arenas.ts";
import {
  autoForm,
  botsForm,
  firstDna,
  nextDna,
  openFormats,
  turnOf,
  type OpenFormat,
} from "./auto.ts";
import { RoomBattle } from "./battle.ts";
import {
  alternateDna,
  clearScore,
  connect,
  disconnect,
  fighter,
  free,
  handover,
  isRefusal,
  join,
  kick,
  lock,
  openAfter,
  passAdmin,
  pickDna,
  playerByToken,
  scoreAfter,
  seat,
  setForm,
  setMode,
  setParams,
  setupOf,
  startIssue,
  type ModelResult,
  type RoomKits,
  type RoomModel,
  type RoomRefusal,
} from "./model.ts";
import type { RoomParams } from "./params.ts";
import { scoreInput, summarize, type BattleSummary } from "./summary.ts";

export type { RoomPhase, RoomView } from "@geometrix/protocol";

/**
 * A command as the room takes it: the protocol's, with the form and the
 * params file unchecked, since the model validates both.
 */
export type RoomCommand =
  | Exclude<ProtocolCommand, { type: "setForm" | "setParams" }>
  | { type: "setForm"; form: unknown }
  | { type: "setParams"; params: unknown };

/** A scored battle at its end, for the record (F4, K-1). */
export type FinishedBattle = {
  n: number;
  /** ISO time of the start. */
  startedAt: string;
  /** With its final hash. */
  log: BattleLog;
  summary: BattleSummary;
};

/**
 * A battle's end as the screens get it: the roomResult message's body, but
 * the time left, which the socket adds when it sends it.
 */
export type RoomResult = Omit<RoomResultMessage, "type" | "remainingMs">;

/** Why a room closed: nobody for too long (V-8), or the server stopping. */
export type RoomCloseReason = "empty" | "shutdown";

export type RoomHostOptions = {
  model: RoomModel;
  roomParams: RoomParams;
  catalog: readonly RoomArena[];
  kits: RoomKits;
  timers: Timers;
  /** ServerConfig.maxCatchUpBattleTicks. */
  maxCatchUp: number;
  /** A battle's seed, in [0, 2^32): crypto.randomInt on the server. */
  seed: () => number;
  /** The wall clock as an ISO string, for the records. */
  isoNow: () => string;
  /** A reopened room's last scored battle, as stored (K-5). */
  lastResult?: RoomResult | null;
};

/** The arena of a training (T-1). */
export const TRAINING_ARENA = "duelo-1x1";

export class RoomHost {
  private current: RoomModel;
  private currentPhase: RoomPhase = "waiting";
  private running: RoomBattle | null = null;
  private startedAt = "";
  private readonly trainings = new Map<number, RoomBattle>();
  private nextTraining = 1;
  private readonly lastRtt = new Map<number, number>();
  private resultTimer: unknown = null;
  /** When the result's time ends (P's D29), while it shows. */
  private resultEndsAt: number | null = null;
  /** The open room's own start (P's D15) and when it fires. */
  private autoTimer: unknown = null;
  private autoAt: number | null = null;
  /** The humans the start was set for (D32), as `openUpkeep` lists them. */
  private timedFor = "";
  /** The open room's humans and battles of the form last drawn (D16, D17). */
  private drawnFor: string | null = null;
  private readonly formats: readonly OpenFormat[];
  private handoverTimer: unknown = null;
  private emptyTimer: unknown = null;
  private isClosed = false;
  private readonly options: RoomHostOptions;
  private readonly changeListeners: (() => void)[] = [];
  private readonly openListeners: ((
    battle: RoomBattle,
    trainee: number | null,
  ) => void)[] = [];
  private readonly finishListeners: ((battle: FinishedBattle) => void)[] = [];
  private readonly resultListeners: ((
    result: RoomResult,
    trainee: number | null,
  ) => void)[] = [];
  private readonly closeListeners: ((reason: RoomCloseReason) => void)[] = [];
  private lastScored: RoomResult | null = null;
  private readonly trainingResults = new Map<number, RoomResult>();

  /**
   * A room from its model; every player starts disconnected (K-5), and a
   * stored admin's handover time starts now.
   */
  constructor(options: RoomHostOptions) {
    this.options = options;
    this.formats = openFormats(options.catalog);
    this.current = structuredClone(options.model);
    this.lastScored = options.lastResult ?? null;
    for (const player of this.current.players) {
      if (player.connected) {
        const left = disconnect(this.current, player.id, this.now);
        if (!isRefusal(left)) this.current = left;
      } else if (player.disconnectedAt !== null) {
        // Stored times are another process's clock.
        player.disconnectedAt = this.now;
      }
    }
    const admin = this.current.players.find((p) => p.id === this.current.admin);
    if (admin !== undefined && admin.disconnectedAt !== null)
      this.scheduleHandover();
    this.checkEmpty();
  }

  get model(): RoomModel {
    return this.current;
  }

  get phase(): RoomPhase {
    return this.currentPhase;
  }

  get code(): string {
    return this.current.code;
  }

  get closed(): boolean {
    return this.isClosed;
  }

  /** The room battle running or showing its result, or null. */
  get battle(): RoomBattle | null {
    return this.running;
  }

  /** A player's training, or null. */
  trainingOf(player: number): RoomBattle | null {
    return this.trainings.get(player) ?? null;
  }

  /** The last scored battle's result, or null before the first. */
  get lastResult(): RoomResult | null {
    return this.lastScored;
  }

  /** The result of a player's ended training, or null. */
  trainingResult(player: number): RoomResult | null {
    return this.trainingResults.get(player) ?? null;
  }

  /** The model or the phase changed (roomState; F4 writes the model). */
  onChange(listener: () => void): void {
    this.changeListeners.push(listener);
  }

  /**
   * A battle opened: the room's (`trainee` null, for everyone not training)
   * or a training (for that player only).
   */
  onBattleOpen(
    listener: (battle: RoomBattle, trainee: number | null) => void,
  ): void {
    this.openListeners.push(listener);
  }

  /** A scored battle ended, with its record (B-4, K-1). */
  onFinished(listener: (battle: FinishedBattle) => void): void {
    this.finishListeners.push(listener);
  }

  /**
   * A battle ended with its summary: the room's (`trainee` null) or a
   * training's.
   */
  onResult(
    listener: (result: RoomResult, trainee: number | null) => void,
  ): void {
    this.resultListeners.push(listener);
  }

  /** The room closed. */
  onClose(listener: (reason: RoomCloseReason) => void): void {
    this.closeListeners.push(listener);
  }

  /** The room as its screens show it. */
  view(): RoomView {
    const m = this.current;
    return {
      code: m.code,
      title: m.title ?? null,
      admin: m.admin,
      players: m.players.map((p) => ({
        id: p.id,
        name: p.name,
        mode: p.mode,
        connected: p.connected,
        rttMs: this.lastRtt.get(p.id) ?? null,
        away: p.away === true,
        alternateDna: p.keepDna !== true,
        removed: p.removed === true,
      })),
      form: structuredClone(m.form),
      params: m.params,
      score: m.score.map((r) => ({ ...r })),
      phase: this.currentPhase,
      battles: m.battles,
      battle: this.running?.id ?? null,
      training: [...this.trainings.keys()].sort((a, b) => a - b),
      startIssue: startIssue(
        m,
        this.currentPhase === "running",
        this.options.catalog,
      ),
      open: m.open === true,
      autoStartMs: this.nextStartMs(),
    };
  }

  /**
   * The open room's next start, ms from now (P's D15, D33): its own start's
   * time left, or while a result shows its time left plus the start's delay
   * (the room starts one then with anyone connected, D31); else null.
   */
  private nextStartMs(): number | null {
    if (this.autoAt !== null) return this.autoAt - this.now;
    const left = this.resultRemaining();
    if (this.current.open !== true || left === null) return null;
    return left + this.options.roomParams.open.startDelayMs;
  }

  /**
   * The room's result time left (P's D29): while its result shows, else
   * null.
   */
  resultRemaining(): number | null {
    if (this.currentPhase !== "result" || this.resultEndsAt === null)
      return null;
    return Math.max(0, this.resultEndsAt - this.now);
  }

  // Players ------------------------------------------------------------------

  /** V-2: a new spectator; returns their id. */
  join(name: unknown, tokenHash: string): number | RoomRefusal {
    if (this.isClosed) return "roomClosed";
    const joined = join(this.current, name, tokenHash);
    if (isRefusal(joined)) return joined;
    this.current = joined.model;
    this.changed();
    return joined.player;
  }

  /** The player a token's hash belongs to (V-3). */
  playerOf(tokenHash: string): number | null {
    return playerByToken(this.current, tokenHash)?.id ?? null;
  }

  /** Whether the admin removed the player (P's D22). */
  removed(player: number): boolean {
    return this.current.players.some((p) => p.id === player && p.removed);
  }

  /**
   * The server's open room, or not (P spec section 11, D14): set at the
   * server's start, so a room stays open only while the server says so.
   */
  setOpen(open: boolean): void {
    if ((this.current.open === true) === open) return;
    const next = structuredClone(this.current);
    if (open) next.open = true;
    else delete next.open;
    this.current = next;
    if (open) {
      if (this.handoverTimer !== null) {
        this.options.timers.clearTimeout(this.handoverTimer);
        this.handoverTimer = null;
      }
    } else {
      const admin = next.players.find((p) => p.id === next.admin);
      if (admin !== undefined && admin.disconnectedAt !== null)
        this.scheduleHandover();
    }
    this.checkEmpty();
    this.changed();
  }

  /**
   * The open room's admin link at each start (D14): the admin's token is
   * replaced, so only the newest link holds the role.
   */
  resetAdminToken(tokenHash: string): void {
    const next = structuredClone(this.current);
    const admin = next.players.find((p) => p.id === next.admin)!;
    admin.tokenHash = tokenHash;
    this.current = next;
    this.changed();
  }

  /** A player's first socket opened (V-3). */
  connect(player: number): RoomRefusal | null {
    if (this.isClosed) return "roomClosed";
    const result = connect(
      this.current,
      player,
      this.now,
      this.times.adminHandoverMs,
    );
    if (isRefusal(result)) return result;
    this.current = result;
    this.running?.playerConnected(player);
    this.trainings.get(player)?.playerConnected(player);
    this.checkEmpty();
    this.changed();
    return null;
  }

  /** A player's last socket closed (D22); the admin's handover starts (V-4). */
  disconnect(player: number): RoomRefusal | null {
    if (this.isClosed) return "roomClosed";
    const result = disconnect(this.current, player, this.now);
    if (isRefusal(result)) return result;
    this.current = result;
    this.running?.playerDisconnected(player);
    this.trainings.get(player)?.playerDisconnected(player);
    if (player === this.current.admin) this.scheduleHandover();
    this.checkEmpty();
    this.changed();
    return null;
  }

  /** A player's ping came back (P10): the last RTT, and a sample in a battle. */
  rtt(player: number, ms: number): void {
    if (this.isClosed) return;
    this.lastRtt.set(player, Math.round(ms));
    if (this.currentPhase === "running") this.running?.sample(player, ms);
  }

  // Commands -------------------------------------------------------------------

  command(player: number, command: RoomCommand): RoomRefusal | null {
    if (this.isClosed) return "roomClosed";
    const { catalog } = this.options;
    const m = this.current;
    switch (command.type) {
      case "setMode":
        return this.apply(setMode(m, player, command.mode));
      case "pickDna":
        return this.apply(pickDna(m, player, command.dna));
      case "setForm":
        return this.apply(setForm(m, player, command.form, catalog));
      case "seat":
        return this.apply(
          seat(m, player, command.player, command.side, command.place),
        );
      case "free":
        return this.apply(free(m, player, command.side, command.place));
      case "lock":
        return this.apply(
          lock(m, player, command.side, command.place, command.dna),
        );
      case "setParams":
        return this.apply(setParams(m, player, command.params));
      case "clearScore":
        return this.apply(clearScore(m, player));
      case "passAdmin":
        return this.apply(passAdmin(m, player, command.to));
      case "kick":
        return this.apply(kick(m, player, command.player));
      case "alternateDna":
        return this.apply(alternateDna(m, player, command.on));
      case "start":
        if (player !== this.current.admin) return "notAdmin";
        return this.start();
      case "stop":
        return this.stop(player);
      case "train":
        return this.train(player, command.dna, command.botDna);
      case "stopTraining":
        return this.stopTraining(player);
    }
  }

  /** B-2: a player's input for their seat in `battle` (or their training). */
  battleInput(
    player: number,
    battle: number,
    command: BattleInputCommand,
  ): RoomRefusal | null {
    const target = this.battleFor(player, battle);
    return target === null ? "noBattle" : target.input(player, command);
  }

  /** B-6: P on a battle screen. */
  battlePause(player: number, battle: number): RoomRefusal | null {
    const target = this.battleFor(player, battle);
    return target === null ? "noBattle" : target.requestPause(player);
  }

  /** Stops everything and forgets the timers (server shutdown or V-8). */
  close(reason: RoomCloseReason = "shutdown"): void {
    if (this.isClosed) return;
    this.isClosed = true;
    this.running?.stop();
    this.running = null;
    for (const training of this.trainings.values()) training.stop();
    this.trainings.clear();
    for (const timer of [
      this.resultTimer,
      this.handoverTimer,
      this.emptyTimer,
      this.autoTimer,
    ])
      if (timer !== null) this.options.timers.clearTimeout(timer);
    this.resultTimer = this.handoverTimer = this.emptyTimer = null;
    this.autoTimer = this.autoAt = null;
    for (const listener of this.closeListeners) listener(reason);
  }

  // Internals ------------------------------------------------------------------

  private get now(): number {
    return this.options.timers.now();
  }

  private get times(): RoomParams["times"] {
    return this.options.roomParams.times;
  }

  private changed(): void {
    this.openUpkeep();
    for (const listener of this.changeListeners) listener();
  }

  /**
   * The open room before each roomState (P's D15-D17, D31, D32): the next
   * battle's form drawn again when its humans or the turn changed (the same
   * arena while they still fit it, a new draw after each battle), a bots'
   * form while someone is connected and nobody plays; its own start set
   * while nothing runs and someone is connected, back to the full delay
   * whenever the next battle's humans change, cleared otherwise.
   */
  private openUpkeep(): void {
    const { timers } = this.options;
    const m = this.current;
    const open = m.open === true;
    const humans = open
      ? m.players
          .filter((p) => p.connected && p.mode === "play" && !p.removed)
          .map((p) => ({ player: p.id, dna: p.dna ?? firstDna(p.id) }))
      : [];
    const someone =
      open && m.players.some((p) => p.connected && p.removed !== true);
    const who = humans.length > 0 ? humans.map((h) => h.player).join(",") : "";
    if (someone) {
      const key = `${m.battles}:${who}`;
      if (key !== this.drawnFor) {
        const sameBattle = this.drawnFor?.split(":")[0] === `${m.battles}`;
        const pick = (n: number) => this.options.seed() % n;
        const form =
          humans.length > 0
            ? autoForm(
                humans,
                turnOf(m.turns ?? 0),
                this.formats,
                pick,
                sameBattle ? m.form.arena : null,
              )
            : botsForm(this.formats, pick);
        if (form !== null) this.current = { ...structuredClone(m), form };
        this.drawnFor = key;
      }
    }
    const due =
      someone &&
      this.currentPhase === "waiting" &&
      !this.isClosed &&
      startIssue(this.current, false, this.options.catalog) === null;
    // D32: the next battle's humans changed: the full delay again.
    if (due && this.autoTimer !== null && this.timedFor !== who) {
      timers.clearTimeout(this.autoTimer);
      this.autoTimer = this.autoAt = null;
    }
    if (due && this.autoTimer === null) {
      const delay = this.options.roomParams.open.startDelayMs;
      this.autoAt = this.now + delay;
      this.timedFor = who;
      this.autoTimer = timers.setTimeout(() => {
        this.autoTimer = this.autoAt = null;
        if (this.start() !== null) this.changed();
      }, delay);
    } else if (!due && this.autoTimer !== null) {
      timers.clearTimeout(this.autoTimer);
      this.autoTimer = this.autoAt = null;
    }
  }

  private apply(result: ModelResult): RoomRefusal | null {
    if (isRefusal(result)) return result;
    this.current = result;
    this.changed();
    return null;
  }

  private connected = (player: number): boolean =>
    this.current.players.some((p) => p.id === player && p.connected);

  /** The training of `player` numbered `battle`, else the room's. */
  private battleFor(player: number, battle: number): RoomBattle | null {
    const training = this.trainings.get(player);
    if (training !== undefined && training.id === battle) return training;
    if (this.running !== null && this.running.id === battle)
      return this.running;
    return null;
  }

  private newBattle(
    id: number,
    arena: string,
    training: boolean,
    setup: ConstructorParameters<typeof RoomBattle>[0]["setup"],
    seats: ConstructorParameters<typeof RoomBattle>[0]["seats"],
  ): RoomBattle {
    return new RoomBattle({
      id,
      arena,
      training,
      setup,
      params: this.current.params,
      seats,
      timers: this.options.timers,
      maxCatchUp: this.options.maxCatchUp,
      pauseCountdownMs: this.options.roomParams.pause.countdownMs,
      connected: this.connected,
    });
  }

  /**
   * B-1: the form's battle starts, by the admin's hand or the open room's
   * own start (P's D15). The seated players' trainings end (T-2).
   */
  private start(): RoomRefusal | null {
    const issue = startIssue(
      this.current,
      this.currentPhase === "running",
      this.options.catalog,
    );
    if (issue !== null) return issue;
    const { setup, seats } = setupOf(
      this.current,
      this.options.seed(),
      this.options.kits,
      this.options.catalog,
    );
    const battle = this.newBattle(
      this.current.battles + 1,
      this.current.form.arena,
      false,
      setup,
      seats,
    );
    for (const s of seats) {
      if (s.player === null) continue;
      this.endTraining(s.player);
    }
    // D50: a result still showing gives way to the new battle.
    if (this.resultTimer !== null) {
      this.options.timers.clearTimeout(this.resultTimer);
      this.resultTimer = null;
    }
    this.resultEndsAt = null;
    this.running = battle;
    this.startedAt = this.options.isoNow();
    this.currentPhase = "running";
    battle.onEnd(() => this.ended(battle));
    for (const listener of this.openListeners) listener(battle, null);
    battle.start();
    this.changed();
    return null;
  }

  /** B-5: the admin drops the running battle; nothing counts. */
  private stop(by: number): RoomRefusal | null {
    if (by !== this.current.admin) return "notAdmin";
    if (this.currentPhase !== "running" || this.running === null)
      return "noBattle";
    this.running.stop();
    this.running = null;
    this.currentPhase = "waiting";
    this.changed();
    return null;
  }

  /**
   * B-4, D23: the score, the record, then the result table for `resultMs`
   * and back to waiting.
   */
  private ended(battle: RoomBattle): void {
    if (this.running !== battle) return;
    const summary = this.summaryOf(battle);
    this.current = openAfter(
      scoreAfter(this.current, battle.seats, scoreInput(summary)),
      battle.dnas,
      battle.active,
      nextDna,
    );
    battle.log.finalHash = battleHash(battle.state);
    const finished: FinishedBattle = {
      n: battle.id,
      startedAt: this.startedAt,
      log: battle.log,
      summary,
    };
    this.currentPhase = "result";
    for (const listener of this.finishListeners) listener(finished);
    this.lastScored = { battle: battle.id, training: false, summary };
    this.resultEndsAt = this.now + this.times.resultMs;
    this.told(this.lastScored, null);
    this.changed();
    this.resultTimer = this.options.timers.setTimeout(() => {
      this.resultTimer = null;
      this.resultEndsAt = null;
      if (this.running !== battle) return;
      this.running = null;
      this.currentPhase = "waiting";
      this.changed();
    }, this.times.resultMs);
  }

  private summaryOf(battle: RoomBattle): BattleSummary {
    return summarize({
      arena: battle.arena,
      seats: battle.seats,
      events: battle.events,
      rtt: battle.rtt,
      badges: this.options.roomParams.badges,
    });
  }

  private told(result: RoomResult, trainee: number | null): void {
    for (const listener of this.resultListeners) listener(result, trainee);
  }

  /** Drops a player's training and its result. */
  private endTraining(player: number): void {
    this.trainings.get(player)?.stop();
    this.trainings.delete(player);
    this.trainingResults.delete(player);
  }

  /**
   * T-1: a private 1×1 against an easy bot, in the duel arena, with the
   * room's params; again to restart. It starts paused (D42). Refused while the
   * player is seated in the running battle.
   */
  private train(player: number, dna: Dna, botDna: Dna): RoomRefusal | null {
    const who = this.current.players.find((p) => p.id === player);
    if (who === undefined) return "unknownPlayer";
    if (!DNAS.includes(dna) || !DNAS.includes(botDna)) return "invalidForm";
    if (
      this.currentPhase === "running" &&
      this.running !== null &&
      this.running.participantOf(player) !== null
    ) {
      return "inBattle";
    }
    const arena = this.options.catalog.find((a) => a.name === TRAINING_ARENA);
    if (arena === undefined) throw new Error(`no arena ${TRAINING_ARENA}`);
    const { kits } = this.options;
    const setup = {
      rule: "grid" as const,
      arena: [...arena.rows],
      seed: this.options.seed(),
      sides: [
        [
          fighter(
            who.name,
            dna,
            presetGambits(DEFAULT_PRESETS[dna]),
            "normal",
            kits,
          ),
        ],
        [
          fighter(
            botName(this.current.code, 1, 0),
            botDna,
            presetGambits(DEFAULT_PRESETS[botDna]),
            "easy",
            kits,
          ),
        ],
      ],
    };
    this.endTraining(player);
    const training = this.newBattle(
      this.nextTraining++,
      TRAINING_ARENA,
      true,
      setup,
      [
        { side: 0, place: 0, player },
        { side: 1, place: 0, player: null },
      ],
    );
    this.trainings.set(player, training);
    training.onEnd(() => {
      if (this.trainings.get(player) !== training) return;
      const result = {
        battle: training.id,
        training: true,
        summary: this.summaryOf(training),
      };
      this.trainingResults.set(player, result);
      this.told(result, player);
    });
    for (const listener of this.openListeners) listener(training, player);
    training.start();
    // D42: it waits with the controls card in front until the player resumes.
    training.requestPause(player);
    this.changed();
    return null;
  }

  /** Leaving one's training, at any time (T-1). */
  private stopTraining(player: number): RoomRefusal | null {
    if (!this.trainings.has(player)) return "noBattle";
    this.endTraining(player);
    this.changed();
    return null;
  }

  private scheduleHandover(): void {
    const { timers } = this.options;
    if (this.handoverTimer !== null) timers.clearTimeout(this.handoverTimer);
    this.handoverTimer = timers.setTimeout(() => {
      this.handoverTimer = null;
      const next = handover(this.current, this.now, this.times.adminHandoverMs);
      if (next === this.current) return;
      this.current = next;
      this.changed();
    }, this.times.adminHandoverMs);
  }

  /** V-8: nobody connected for `emptyRoomMs` closes the room (not the open one). */
  private checkEmpty(): void {
    const { timers } = this.options;
    const anyone = this.current.players.some((p) => p.connected);
    if (anyone || this.current.open === true) {
      if (this.emptyTimer !== null) timers.clearTimeout(this.emptyTimer);
      this.emptyTimer = null;
    } else if (this.emptyTimer === null) {
      this.emptyTimer = timers.setTimeout(() => {
        this.emptyTimer = null;
        this.close("empty");
      }, this.times.emptyRoomMs);
    }
  }
}
