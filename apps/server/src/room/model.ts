// The room's model (M2 combat mode spec V-1..V-7, D13-D15, D19; plan section
// 4, P4, P7): its players, the admin and its handover, each player's mode,
// the form of the next battle (sides of places, human or bot), the DNA picks
// and locks, the battle params, the score and the start's refusals. Pure: each
// function takes the model and the time it needs and returns a new model or a
// refusal, so the room flows are tested with a fake clock and no sockets.
//
// The form is always the next battle's: a running battle keeps its own seats
// (battle.ts), so a player who switches to "watch" mid-battle frees the place
// for the next one and still plays the creep they have (D21).
//
// The types a client sees (the form, places, score, the refusals) are the
// protocol's (room.ts there).

import {
  DEFAULT_PRESETS,
  DNAS,
  parseBattleParams,
  presetGambits,
  REACTIONS,
  type BattleParams,
  type BattleSetup,
  type Dna,
  type ParticipantSetup,
  type Reaction,
} from "@geometrix/battle";
import {
  ROOM_PRESETS,
  type HumanPlace,
  type Place,
  type RoomForm,
  type RoomMode,
  type RoomPreset,
  type RoomRefusal,
  type ScoreRow,
  botName,
} from "@geometrix/protocol";
import type { Params } from "@geometrix/sim";
import { arenaFits, drawZones, type RoomArena } from "./arenas.ts";

export { ROOM_PRESETS };
export type {
  BotPlace,
  HumanPlace,
  Place,
  RoomForm,
  RoomMode,
  RoomPreset,
  RoomRefusal,
  ScoreRow,
} from "@geometrix/protocol";

export type RoomPlayer = {
  id: number;
  name: string;
  /** sha256 of the player's token, as the world players' (P9). */
  tokenHash: string;
  /** "play": seated or waiting for a place; "watch": a spectator (D14). */
  mode: RoomMode;
  connected: boolean;
  /** Since when, while connected: the handover's order (V-4). */
  connectedSince: number | null;
  /** Since when, while disconnected after having connected. */
  disconnectedAt: number | null;
  /** The admin removed them (P's D22): their token is refused for good. */
  removed?: true;
  /**
   * The open room's (P's D18): the DNA of their next battle (absent: their
   * first, `firstDna`), and whether they keep it instead of alternating.
   */
  dna?: Dna;
  keepDna?: true;
  /** Sent back to watching for a battle with no input (P's D21). */
  away?: true;
};

export type RoomModel = {
  code: string;
  /** The name its creator gave it; absent on a room with none (D54). */
  title?: string;
  admin: number;
  /** In id order. */
  players: RoomPlayer[];
  nextPlayer: number;
  form: RoomForm;
  params: BattleParams;
  /** In player order; a row from a player's first battle. */
  score: ScoreRow[];
  /** Scored battles so far: the next one is number `battles + 1`. */
  battles: number;
  /**
   * The server's open room (P spec section 11, D14): the admin role never
   * passes on, and the room never closes for being empty.
   */
  open?: true;
  /**
   * The open room's scored battles with a human in them: D16's turn, which
   * bots' battles do not shift (P's D31). Absent: none.
   */
  turns?: number;
};

export type ModelResult = RoomModel | RoomRefusal;

export function isRefusal<T>(result: T | RoomRefusal): result is RoomRefusal {
  return typeof result === "string";
}

/** A DNA's max HP and capacity, which the world's params own (D18, plan section 3). */
export type RoomKit = { maxHp: number; capacity: number };
export type RoomKits = Record<Dna, RoomKit>;

/** Each DNA's max HP and base capacity in the server's sim params. */
export function roomKits(world: Params): RoomKits {
  const kit = (dna: Dna): RoomKit => ({
    maxHp: world.hp.dna[dna].max,
    capacity: world.dna[dna].capacity,
  });
  return {
    square: kit("square"),
    triangle: kit("triangle"),
    circle: kit("circle"),
  };
}

/** The room's longest name, as the world's (protocol joinRequest). */
export const MAX_NAME = 32;

/** A trimmed guest name, or null when it is empty or too long. */
export function roomName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.trim();
  return name.length === 0 || name.length > MAX_NAME ? null : name;
}

/**
 * The form of a new room (an interpretation): the duel, two human places with
 * the first two DNAs, nothing locked. The admin's shortcuts change it.
 */
export function defaultForm(): RoomForm {
  const human = (dna: Dna): HumanPlace => ({
    kind: "human",
    player: null,
    dna,
    locked: false,
  });
  return {
    sides: [[human(DNAS[0])], [human(DNAS[1])]],
    arena: "duelo-1x1",
  };
}

function copy(model: RoomModel): RoomModel {
  return structuredClone(model);
}

function playerOf(model: RoomModel, id: number): RoomPlayer | undefined {
  return model.players.find((p) => p.id === id);
}

/** Every human place, with where it is, in side then place order. */
function humanPlaces(
  form: RoomForm,
): { side: number; place: number; at: HumanPlace }[] {
  return form.sides.flatMap((places, side) =>
    places.flatMap((at, place) =>
      at.kind === "human" ? [{ side, place, at }] : [],
    ),
  );
}

/** The place a player sits in, or undefined. */
export function seatOf(
  model: RoomModel,
  player: number,
): { side: number; place: number; at: HumanPlace } | undefined {
  return humanPlaces(model.form).find((h) => h.at.player === player);
}

/**
 * Seats each connected player in "play" mode with no place, in id order, in
 * the first free human place (V-5): a place that frees up goes to whoever was
 * waiting.
 */
function fill(model: RoomModel): void {
  for (const player of model.players) {
    if (player.mode !== "play" || !player.connected || player.removed) continue;
    if (seatOf(model, player.id) !== undefined) continue;
    const free = humanPlaces(model.form).find((h) => h.at.player === null);
    if (free === undefined) return;
    free.at.player = player.id;
  }
}

function unseat(model: RoomModel, player: number): void {
  const seat = seatOf(model, player);
  if (seat !== undefined) seat.at.player = null;
}

// Players --------------------------------------------------------------------

/**
 * A new room with its creator as the admin (V-1), a spectator not connected
 * yet: the socket connects next (F3).
 */
export function createRoom(
  code: string,
  creator: { name: string; tokenHash: string },
  params: BattleParams,
  title?: string,
): RoomModel {
  return {
    code,
    ...(title === undefined ? {} : { title }),
    admin: 1,
    players: [newPlayer(1, creator.name, creator.tokenHash)],
    nextPlayer: 2,
    form: defaultForm(),
    params: structuredClone(params),
    score: [],
    battles: 0,
  };
}

function newPlayer(id: number, name: string, tokenHash: string): RoomPlayer {
  return {
    id,
    name,
    tokenHash,
    mode: "watch",
    connected: false,
    connectedSince: null,
    disconnectedAt: null,
  };
}

/**
 * Someone who opened the link and gave a name (V-2): a spectator, not
 * connected until their socket is. Names need not be unique.
 */
export function join(
  model: RoomModel,
  name: unknown,
  tokenHash: string,
): { model: RoomModel; player: number } | RoomRefusal {
  const valid = roomName(name);
  if (valid === null) return "invalidName";
  const next = copy(model);
  const id = next.nextPlayer++;
  next.players.push(newPlayer(id, valid, tokenHash));
  return { model: next, player: id };
}

/** The player a token's hash belongs to (V-3), or undefined. */
export function playerByToken(
  model: RoomModel,
  tokenHash: string,
): RoomPlayer | undefined {
  return model.players.find((p) => p.tokenHash === tokenHash);
}

/**
 * A player's socket connected, the first time or back with their token
 * (V-3): role, mode and place are the model's, so nothing else changes. A
 * waiting player may get a place; a handover that was due happens.
 */
export function connect(
  model: RoomModel,
  player: number,
  now: number,
  handoverMs: number,
): ModelResult {
  const next = copy(model);
  const who = playerOf(next, player);
  if (who === undefined) return "unknownPlayer";
  if (!who.connected) {
    who.connected = true;
    who.connectedSince = now;
    who.disconnectedAt = null;
  }
  fill(next);
  return handover(next, now, handoverMs);
}

/**
 * A player's last socket closed. Their place stays theirs (D22); the admin
 * may free it.
 */
export function disconnect(
  model: RoomModel,
  player: number,
  now: number,
): ModelResult {
  const next = copy(model);
  const who = playerOf(next, player);
  if (who === undefined) return "unknownPlayer";
  if (who.connected) {
    who.connected = false;
    who.connectedSince = null;
    who.disconnectedAt = now;
  }
  return next;
}

/**
 * V-4: an admin disconnected for `handoverMs` or longer passes the role to
 * the player connected the longest (the oldest `connectedSince`, then the
 * lowest id). With nobody connected the role stays, and passes on the next
 * connection. The model itself when nothing changes.
 */
export function handover(
  model: RoomModel,
  now: number,
  handoverMs: number,
): RoomModel {
  if (model.open === true) return model;
  const admin = playerOf(model, model.admin);
  if (admin === undefined || admin.connected) return model;
  if (admin.disconnectedAt === null || now - admin.disconnectedAt < handoverMs)
    return model;
  const heir = model.players
    .filter((p) => p.connected)
    .sort(
      (a, b) =>
        (a.connectedSince ?? 0) - (b.connectedSince ?? 0) || a.id - b.id,
    )[0];
  if (heir === undefined) return model;
  const next = copy(model);
  next.admin = heir.id;
  return next;
}

// Modes and places -------------------------------------------------------------

/**
 * V-5, D14: "play" seats the player in the first free human place, in side
 * then place order, or leaves them waiting for one; "watch" frees their place
 * for the next battle, and whoever waits takes it.
 */
export function setMode(
  model: RoomModel,
  player: number,
  mode: RoomMode,
): ModelResult {
  const next = copy(model);
  const who = playerOf(next, player);
  if (who === undefined) return "unknownPlayer";
  who.mode = mode;
  if (mode === "play") delete who.away;
  if (mode === "watch") unseat(next, player);
  fill(next);
  return next;
}

/** D15: the DNA of one's own place, while it is not locked. */
export function pickDna(
  model: RoomModel,
  player: number,
  dna: unknown,
): ModelResult {
  if (!DNAS.includes(dna as Dna)) return "invalidForm";
  const next = copy(model);
  const seat = seatOf(next, player);
  if (seat === undefined) return "notSeated";
  if (seat.at.locked) return seat.at.dna === dna ? next : "dnaLocked";
  seat.at.dna = dna as Dna;
  // P's D18: the open room keeps the pick for the forms it draws.
  if (next.open === true) playerOf(next, player)!.dna = dna as Dna;
  return next;
}

/**
 * P's D18: whether a player of the open room alternates DNAs battle after
 * battle (on, the default) or keeps the one they pick.
 */
export function alternateDna(
  model: RoomModel,
  player: number,
  on: unknown,
): ModelResult {
  if (typeof on !== "boolean") return "invalidForm";
  const next = copy(model);
  const who = playerOf(next, player);
  if (who === undefined) return "unknownPlayer";
  if (on) delete who.keepDna;
  else who.keepDna = true;
  return next;
}

/**
 * The open room after one of its battles (P's D18, D21, D31): each seated
 * player who alternates gets the next DNA; one who sent no input in the whole
 * battle goes back to watching, marked away; a battle with a human moves
 * the together/against turn. Other rooms: unchanged.
 */
export function openAfter(
  model: RoomModel,
  played: ReadonlyMap<number, Dna>,
  active: ReadonlySet<number>,
  next: (dna: Dna) => Dna,
): RoomModel {
  if (model.open !== true) return model;
  const after = copy(model);
  if (played.size > 0) after.turns = (after.turns ?? 0) + 1;
  for (const [player, dna] of played) {
    const who = playerOf(after, player);
    if (who === undefined) continue;
    who.dna = who.keepDna === true ? dna : next(dna);
    if (active.has(player) || who.mode !== "play") continue;
    who.mode = "watch";
    who.away = true;
    unseat(after, player);
  }
  fill(after);
  return after;
}

// The admin's commands -----------------------------------------------------------

function admin(model: RoomModel, by: number): RoomModel | RoomRefusal {
  return model.admin === by ? copy(model) : "notAdmin";
}

function humanAt(
  model: RoomModel,
  side: unknown,
  place: unknown,
): HumanPlace | RoomRefusal {
  if (!Number.isSafeInteger(side) || !Number.isSafeInteger(place))
    return "noPlace";
  const at = model.form.sides[side as number]?.[place as number];
  if (at === undefined || at.kind !== "human") return "noPlace";
  return at;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The form the admin sent, checked and copied with no players in it; or
 * null. Sides 2..maxSides, places 1..maxPerSide each (the battle's limits),
 * an arena of the catalog. Whether the arena fits is the start's (V-7).
 */
function formOf(
  input: unknown,
  params: BattleParams,
  catalog: readonly RoomArena[],
): RoomForm | null {
  if (!isRecord(input) || !Array.isArray(input.sides)) return null;
  const { arena, sides } = input;
  if (!catalog.some((a) => a.name === arena)) return null;
  const { maxSides, maxPerSide } = params.limits;
  if (sides.length < 2 || sides.length > maxSides) return null;
  const form: RoomForm = { sides: [], arena: arena as string };
  for (const places of sides as unknown[]) {
    if (!Array.isArray(places)) return null;
    if (places.length < 1 || places.length > maxPerSide) return null;
    const side: Place[] = [];
    for (const place of places as unknown[]) {
      if (!isRecord(place) || !DNAS.includes(place.dna as Dna)) return null;
      const dna = place.dna as Dna;
      if (place.kind === "human") {
        if (typeof place.locked !== "boolean") return null;
        side.push({ kind: "human", player: null, dna, locked: place.locked });
      } else if (place.kind === "bot") {
        if (!ROOM_PRESETS.includes(place.preset as RoomPreset)) return null;
        if (!REACTIONS.includes(place.reaction as Reaction)) return null;
        side.push({
          kind: "bot",
          dna,
          preset: place.preset as RoomPreset,
          reaction: place.reaction as Reaction,
        });
      } else {
        return null;
      }
    }
    form.sides.push(side);
  }
  return form;
}

/**
 * V-6: the admin's new form. Every seated player whose (side, place) is
 * still human keeps it, and their DNA pick unless the new place is locked;
 * the players it drops wait for a place, which the free ones fill. The form's
 * own `player` fields are ignored: seats are the room's.
 */
export function setForm(
  model: RoomModel,
  by: number,
  input: unknown,
  catalog: readonly RoomArena[],
): ModelResult {
  const next = admin(model, by);
  if (isRefusal(next)) return next;
  const form = formOf(input, next.params, catalog);
  if (form === null) return "invalidForm";
  for (const { side, place, at } of humanPlaces(next.form)) {
    const kept = form.sides[side]?.[place];
    if (at.player === null || kept?.kind !== "human") continue;
    kept.player = at.player;
    if (!kept.locked) kept.dna = at.dna;
  }
  next.form = form;
  fill(next);
  return next;
}

/**
 * The admin seats a player in a human place (D13, D14): they leave any other
 * place and switch to "play". Refused when someone else sits there.
 */
export function seat(
  model: RoomModel,
  by: number,
  player: number,
  side: unknown,
  place: unknown,
): ModelResult {
  const next = admin(model, by);
  if (isRefusal(next)) return next;
  const who = playerOf(next, player);
  if (who === undefined) return "unknownPlayer";
  const at = humanAt(next, side, place);
  if (isRefusal(at)) return at;
  if (at.player === player) return next;
  if (at.player !== null) return "placeTaken";
  unseat(next, player);
  at.player = player;
  who.mode = "play";
  fill(next);
  return next;
}

/**
 * The admin frees a human place (D13, D22): its player becomes a spectator,
 * so they do not take it back at once, and whoever waits takes it.
 */
export function free(
  model: RoomModel,
  by: number,
  side: unknown,
  place: unknown,
): ModelResult {
  const next = admin(model, by);
  if (isRefusal(next)) return next;
  const at = humanAt(next, side, place);
  if (isRefusal(at)) return at;
  if (at.player === null) return next;
  const who = playerOf(next, at.player);
  if (who !== undefined) who.mode = "watch";
  at.player = null;
  fill(next);
  return next;
}

/** The admin locks a human place's DNA to `dna`, or unlocks it (null; D3). */
export function lock(
  model: RoomModel,
  by: number,
  side: unknown,
  place: unknown,
  dna: unknown,
): ModelResult {
  const next = admin(model, by);
  if (isRefusal(next)) return next;
  const at = humanAt(next, side, place);
  if (isRefusal(at)) return at;
  if (dna === null) {
    at.locked = false;
    return next;
  }
  if (!DNAS.includes(dna as Dna)) return "invalidForm";
  at.locked = true;
  at.dna = dna as Dna;
  return next;
}

/**
 * The admin's rules (D20): a whole battle params file, the rules panel's or
 * an imported one, validated as the server's GEO_BATTLE_PARAMS.
 */
export function setParams(
  model: RoomModel,
  by: number,
  input: unknown,
): ModelResult {
  const next = admin(model, by);
  if (isRefusal(next)) return next;
  try {
    next.params = structuredClone(parseBattleParams(input));
  } catch {
    return "invalidParams";
  }
  return next;
}

export function clearScore(model: RoomModel, by: number): ModelResult {
  const next = admin(model, by);
  if (isRefusal(next)) return next;
  next.score = [];
  return next;
}

/**
 * P's D22: the admin removes a player for good: out of their place (a bot's
 * from the next battle on) and back to watching; the sockets refuse their
 * token from then on. The admin cannot remove themselves.
 */
export function kick(
  model: RoomModel,
  by: number,
  player: number,
): ModelResult {
  const next = admin(model, by);
  if (isRefusal(next)) return next;
  if (player === next.admin) return "cannotKickAdmin";
  const who = playerOf(next, player);
  if (who === undefined || who.removed) return "unknownPlayer";
  who.removed = true;
  who.mode = "watch";
  unseat(next, player);
  fill(next);
  return next;
}

/** D13: the admin hands the role to another player of the room. */
export function passAdmin(
  model: RoomModel,
  by: number,
  to: number,
): ModelResult {
  const next = admin(model, by);
  if (isRefusal(next)) return next;
  if (playerOf(next, to) === undefined) return "unknownPlayer";
  if (playerOf(next, to)!.removed) return "unknownPlayer";
  next.admin = to;
  return next;
}

// Starting a battle -----------------------------------------------------------------

/**
 * V-7: why the admin cannot start now, or null. `running`: a battle is on; one
 * whose result still shows is no bar (D50).
 */
export function startIssue(
  model: RoomModel,
  running: boolean,
  catalog: readonly RoomArena[],
): RoomRefusal | null {
  if (running) return "battleRunning";
  const arena = catalog.find((a) => a.name === model.form.arena);
  const places = model.form.sides.map((s) => s.length);
  if (arena === undefined || !arenaFits(arena, places))
    return "arenaDoesNotFit";
  if (humanPlaces(model.form).some((h) => h.at.player === null))
    return "humanPlaceEmpty";
  return null;
}

/** As the room's screens name a DNA: a bot's name. */
export const DNA_LABELS: Record<Dna, string> = {
  square: "Quadrado",
  triangle: "Triângulo",
  circle: "Círculo",
};

/** Who plays a participant: a player, or nobody (a bot). */
export type Seat = { side: number; place: number; player: number | null };

/** The fighter of a place (B-1): full HP, an empty carry (D18). */
export function fighter(
  name: string,
  dna: Dna,
  gambits: ParticipantSetup["gambits"],
  reaction: Reaction,
  kits: RoomKits,
): ParticipantSetup {
  const { maxHp, capacity } = kits[dna];
  return {
    name,
    dna,
    hp: maxHp,
    maxHp,
    carry: { materia: 0, cristal: 0 },
    capacity,
    gambits,
    reaction,
  };
}

/**
 * The battle of the form (B-1, plan section 4): each side's places in order.
 * A human place is named after its player and gets its DNA's default preset,
 * which plays while the player is away (D22), at the normal reaction (the
 * world's for a team with no bot); a bot has its place's name (D55), its preset and
 * difficulty (D7). `seats` lists who plays each participant, in the setup's
 * order, which is the battle's participant order (ids 1, 2, ...). With three
 * sides or more the seed draws which side gets which zone (D37). The form
 * must have passed startIssue.
 */
export function setupOf(
  model: RoomModel,
  seed: number,
  kits: RoomKits,
  catalog: readonly RoomArena[],
): { setup: BattleSetup; seats: Seat[] } {
  const arena = catalog.find((a) => a.name === model.form.arena);
  if (arena === undefined) throw new Error(`no arena ${model.form.arena}`);
  const seats: Seat[] = [];
  const sides = model.form.sides.map((places, side) =>
    places.map((at, place) => {
      if (at.kind === "bot") {
        seats.push({ side, place, player: null });
        return fighter(
          botName(model.code, side, place),
          at.dna,
          presetGambits(at.preset),
          at.reaction,
          kits,
        );
      }
      const who = at.player === null ? undefined : playerOf(model, at.player);
      if (who === undefined) throw new Error("setupOf: a human place is empty");
      seats.push({ side, place, player: who.id });
      return fighter(
        who.name,
        at.dna,
        presetGambits(DEFAULT_PRESETS[at.dna]),
        "normal",
        kits,
      );
    }),
  );
  return {
    setup: {
      rule: "grid",
      arena: drawZones(arena.rows, sides.length, seed),
      seed,
      sides,
    },
    seats,
  };
}

/** What a battle's end gives each participant for the score (D19). */
export type ScoreInput = {
  winnerSide: number | null;
  /** In the seats' order. */
  participants: { side: number; kills: number; deaths: number }[];
};

/**
 * The score after a battle (D19, B-4): per player seated in it, a battle,
 * a win when their side won (alive or dead; a draw gives none), the kills of
 * their participant and its death. Bots count for nobody. Also counts the
 * room's scored battle.
 */
export function scoreAfter(
  model: RoomModel,
  seats: readonly Seat[],
  result: ScoreInput,
): RoomModel {
  const next = copy(model);
  next.battles += 1;
  seats.forEach((seat, i) => {
    if (seat.player === null) return;
    const mine = result.participants[i]!;
    let row = next.score.find((r) => r.player === seat.player);
    if (row === undefined) {
      row = { player: seat.player, battles: 0, wins: 0, kills: 0, deaths: 0 };
      next.score.push(row);
      next.score.sort((a, b) => a.player - b.player);
    }
    row.battles += 1;
    if (result.winnerSide !== null && mine.side === result.winnerSide)
      row.wins += 1;
    row.kills += mine.kills;
    row.deaths += mine.deaths;
  });
  return next;
}
