// A room's running battle (M2 combat mode spec B-1..B-3, B-6, D16, D21, D22;
// plan section 4, P2, P4): the battle state and its log, the seats, the
// events kept for the summary and the frames' base, stepped in real time by
// the server's BattleClock as the junction's real-time battles are. A
// training is one too, with one human seat (P16).
//
// Control (P4): every participant is created under its gambits; on tick 0
// the room hands each seat whose player is connected to them (control:
// human), a disconnect hands it back to the gambits and a reconnect to the
// player again (D22). Those are commands in the log, so the replay matches.
// Each tick applies the room's control commands first, then the players'
// inputs, in arrival order (ADR-0011 rule 6: only commands reach the battle).

import {
  battleView,
  countdownTicks,
  createBattle,
  createLog,
  findParticipant,
  stepLogged,
  type BattleEvent,
  type BattleLog,
  type BattleParams,
  type BattleSetup,
  type BattleState,
  type BattleView,
  type Controller,
  type Dna,
} from "@geometrix/battle";
import {
  diffBattleView,
  emptyBattleSent,
  type BattleInputCommand,
  type BattleSent,
  type BattleViewDelta,
  type RoomBattleOpenMessage,
  type RoomHoldMessage,
} from "@geometrix/protocol";
import { BattleClock, type RealtimeTicking } from "../battle-clock.ts";
import type { Timers } from "../loop.ts";
import type { RoomRefusal, Seat } from "./model.ts";
import { RoomPause } from "./pause.ts";

/**
 * A tick of the battle as its screens get it: the battleFrame message's body
 * (F3 sends it with battleId = `battle`, with no roster).
 */
export type RoomFrame = {
  battle: number;
  delta: BattleViewDelta;
  events: BattleEvent[];
};

/** The pause's state for the screens: the roomHold message's body. */
export type RoomHold = Omit<RoomHoldMessage, "type">;

export type RoomBattleOptions = {
  /** The room's battle number, or a training's. */
  id: number;
  /** The arena's name in the catalog. */
  arena: string;
  training: boolean;
  setup: BattleSetup;
  params: BattleParams;
  /** Who plays each participant, in the setup's order (model.setupOf). */
  seats: readonly Seat[];
  timers: Timers;
  /** The battle clock's catch-up (ServerConfig.maxCatchUpBattleTicks). */
  maxCatchUp: number;
  /** The pause's countdown (room params `pause.countdownMs`). */
  pauseCountdownMs: number;
  /** Whether a player has a socket open now. */
  connected: (player: number) => boolean;
};

/** A seat with the participant it plays. */
export type BattleSeat = Seat & { participant: number };

export class RoomBattle implements RealtimeTicking {
  readonly id: number;
  readonly arena: string;
  readonly training: boolean;
  readonly state: BattleState;
  readonly log: BattleLog;
  readonly seats: readonly BattleSeat[];
  /** Every event of the battle, kept for the summary (plan section 5). */
  readonly events: BattleEvent[] = [];
  /** RTT samples (ms) of each player received while the battle ran (P10). */
  readonly rtt = new Map<number, number[]>();
  /** The players who sent any input to their participant (P's D21). */
  readonly active = new Set<number>();
  /** Each seated player's DNA in this battle (P's D18). */
  readonly dnas = new Map<number, Dna>();
  readonly pause: RoomPause;
  private readonly clock: BattleClock;
  private readonly sent: BattleSent = emptyBattleSent();
  private readonly isConnected: (player: number) => boolean;
  /** The room's control commands for the next tick. */
  private control: unknown[] = [];
  /** The players' inputs for the next tick. */
  private inputs: BattleInputCommand[] = [];
  /** Who each seated participant is handed to by the commands queued so far. */
  private readonly controllers = new Map<number, Controller>();
  private stopped = false;
  private readonly frameListeners: ((frame: RoomFrame) => void)[] = [];
  private readonly holdListeners: ((hold: RoomHold) => void)[] = [];
  private readonly endListeners: (() => void)[] = [];

  /** Creates the battle (throws BattleSetupError on an invalid setup). */
  constructor(options: RoomBattleOptions) {
    this.id = options.id;
    this.arena = options.arena;
    this.training = options.training;
    this.state = createBattle(options.setup, options.params);
    this.log = createLog(options.setup, options.params);
    if (this.state.participants.length !== options.seats.length) {
      throw new Error("RoomBattle: one seat per participant");
    }
    this.seats = options.seats.map((seat, i) => ({
      ...seat,
      participant: this.state.participants[i]!.id,
    }));
    options.seats.forEach((seat, i) => {
      if (seat.player !== null)
        this.dnas.set(seat.player, this.state.participants[i]!.dna);
    });
    this.isConnected = options.connected;
    this.clock = new BattleClock(
      this,
      options.timers,
      1000 / options.params.tick.ticksPerSecond,
      options.maxCatchUp,
    );
    this.pause = new RoomPause(
      options.timers,
      options.pauseCountdownMs,
      {
        hold: (held) => {
          if (held) this.clock.stop();
          else this.clock.start();
        },
        starting: () => this.state.tick < countdownTicks(this.state.params),
        changed: () => this.pauseChanged(),
      },
      options.training,
    );
    // Tick 0: each seat whose player is here plays it (P4).
    for (const seat of this.seats) {
      if (seat.player === null) continue;
      this.controllers.set(seat.participant, "gambits");
      if (this.isConnected(seat.player)) this.hand(seat.participant, "human");
    }
  }

  /** "ended" once the battle is over or stopped: the clock stops on it. */
  get status(): "running" | "ended" {
    return this.stopped || this.state.ended !== null ? "ended" : "running";
  }

  /** Starts the clock: the first tick comes one tick from now. */
  start(): void {
    this.clock.start();
  }

  /** B-5: the admin's stop. Nothing more happens; the end is not told. */
  stop(): void {
    this.stopped = true;
    this.clock.stop();
    this.pause.stop();
  }

  onFrame(listener: (frame: RoomFrame) => void): void {
    this.frameListeners.push(listener);
  }

  onHold(listener: (hold: RoomHold) => void): void {
    this.holdListeners.push(listener);
  }

  /** Called once, after the frame of the tick the battle ended on. */
  onEnd(listener: () => void): void {
    this.endListeners.push(listener);
  }

  /** The participant a player plays here, or null. */
  participantOf(player: number): number | null {
    return this.seats.find((s) => s.player === player)?.participant ?? null;
  }

  /** One battle tick (the clock's), with the commands that arrived. */
  realtimeTick(): void {
    if (this.status === "ended") return;
    const commands = [...this.control, ...this.inputs];
    this.control = [];
    this.inputs = [];
    const events = stepLogged(this.state, this.log, commands);
    for (const event of events) this.events.push(event);
    const frame: RoomFrame = {
      battle: this.id,
      delta: diffBattleView(this.sent, battleView(this.state)),
      events,
    };
    for (const listener of this.frameListeners) listener(frame);
    if (this.state.ended !== null) {
      this.pause.stop();
      for (const listener of this.endListeners) listener();
    }
  }

  /**
   * B-2: a player's input, only for the participant of their seat. While the
   * battle is held only each participant's latest intent waits for the
   * resume (a key let go in the pause must not stay down); the one-shot
   * commands are dropped, as the world's (R plan P11).
   */
  input(player: number, command: BattleInputCommand): RoomRefusal | null {
    if (this.status === "ended") return "noBattle";
    if (this.participantOf(player) !== command.id) return "notYourParticipant";
    this.active.add(player);
    if (this.pause.held) {
      if (command.type !== "intent") return null;
      this.inputs = this.inputs.filter(
        (c) => c.type !== "intent" || c.id !== command.id,
      );
    }
    this.inputs.push(command);
    return null;
  }

  /**
   * P (B-6): only from a player whose participant is in the arena; refused
   * during a countdown.
   */
  requestPause(player: number): RoomRefusal | null {
    if (this.status === "ended") return "noBattle";
    const id = this.participantOf(player);
    if (id === null || findParticipant(this.state, id) === undefined) {
      return "notControlling";
    }
    return this.pause.request(player);
  }

  /** A player's socket is back: they take their participant again (D22). */
  playerConnected(player: number): void {
    const id = this.participantOf(player);
    if (id !== null && this.status === "running") this.hand(id, "human");
  }

  /**
   * A player's last socket closed: their participant plays by its gambits
   * (D22); a paused battle with no seated human left resumes.
   */
  playerDisconnected(player: number): void {
    const id = this.participantOf(player);
    if (id === null || this.status === "ended") return;
    this.hand(id, "gambits");
    this.releaseIfAlone();
  }

  /** The view now, with the frames' base brought up to it (P8). */
  opening(): BattleView {
    const view = battleView(this.state);
    diffBattleView(this.sent, view);
    return view;
  }

  /** What a screen opening the battle gets (P8). */
  screen(): RoomBattleOpenMessage {
    const view = this.opening();
    const fighters = this.log.setup.sides.flat();
    return {
      type: "roomBattleOpen",
      battle: this.id,
      training: this.training,
      arenaName: this.arena,
      arena: this.state.arena,
      params: this.log.params,
      seats: this.seats.map((seat, i) => ({
        participant: seat.participant,
        side: seat.side,
        place: seat.place,
        player: seat.player,
        name: fighters[i]!.name,
        reaction: seat.player === null ? fighters[i]!.reaction : null,
      })),
      view,
    };
  }

  /** The pause as the screens show it now. */
  hold(): RoomHold {
    return {
      battle: this.id,
      state: this.pause.state,
      remainingMs: this.pause.remainingMs,
      by: this.pause.by,
    };
  }

  /** A player's ping came back while the battle ran (P10). */
  sample(player: number, ms: number): void {
    if (this.status === "ended") return;
    const list = this.rtt.get(player) ?? [];
    list.push(ms);
    this.rtt.set(player, list);
  }

  /** Queues a control command when it changes who has the participant. */
  private hand(participant: number, controller: Controller): void {
    if (this.controllers.get(participant) === controller) return;
    if (findParticipant(this.state, participant) === undefined) return;
    this.controllers.set(participant, controller);
    this.control.push({ type: "control", id: participant, controller });
  }

  /** Whether a seated player with a participant in the arena is connected. */
  private humanHere(): boolean {
    return this.seats.some(
      (s) =>
        s.player !== null &&
        this.isConnected(s.player) &&
        findParticipant(this.state, s.participant) !== undefined,
    );
  }

  private releaseIfAlone(): void {
    if (this.pause.state === "paused" && !this.humanHere()) {
      this.pause.release();
    }
  }

  private pauseChanged(): void {
    const hold = this.hold();
    for (const listener of this.holdListeners) listener(hold);
    this.releaseIfAlone();
  }
}
