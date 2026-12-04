// The combat mode's room as its screens see it (M2 combat mode plan sections
// 4-6, P8, P9, P13): the room's state, form, places and score, a battle's
// summary with its badges and moments, the server's messages on /ws/room, the
// session's shapes (HTTP and the downloaded file) and the room's refusals.
// Types and plain constants only: the client imports the constants from
// "@geometrix/protocol/stream". The client's messages and the HTTP bodies,
// checked with zod, are in room-messages.ts.

import { NAMES, nameAt } from "@geometrix/sim";
import type {
  Arena,
  BattleLog,
  BattleParams,
  BattleView,
  Dna,
  Reaction,
  Result,
} from "@geometrix/battle";
import type { BattleFrameMessage } from "./index.ts";

// The room -------------------------------------------------------------------

/** The presets a bot may have (P7): `carrier` only flees, and cannot here. */
export const ROOM_PRESETS = ["frontline", "marksman", "skirmisher"] as const;
export type RoomPreset = (typeof ROOM_PRESETS)[number];

/** "play": seated or waiting for a place; "watch": a spectator (D14). */
export type RoomMode = "play" | "watch";

export type HumanPlace = {
  kind: "human";
  player: number | null;
  dna: Dna;
  /** The admin's lock: the player cannot change the DNA (D3, D15). */
  locked: boolean;
};

export type BotPlace = {
  kind: "bot";
  dna: Dna;
  preset: RoomPreset;
  /** The bot's difficulty (D7, P7). */
  reaction: Reaction;
};

export type Place = HumanPlace | BotPlace;

/** The next battle: its sides of places, in spawn order, and its arena. */
export type RoomForm = { sides: Place[][]; arena: string };

/** A player's score across the room's battles (D19). */
export type ScoreRow = {
  player: number;
  battles: number;
  wins: number;
  kills: number;
  deaths: number;
};

/** An arena of the room's catalog (plan section 3), sent in the welcome. */
export type RoomArena = {
  name: string;
  /** As the room's screens show it. */
  label: string;
  width: number;
  height: number;
  /** Spawn zones: the most sides it takes. */
  zones: number;
  /** Cells of its smallest zone: the most places a side may have. */
  smallestZone: number;
  rows: string[];
};

/** `result`: the ended battle's table, before everyone is back (D23). */
export type RoomPhase = "waiting" | "running" | "result";

export type RoomPlayerView = {
  id: number;
  name: string;
  mode: RoomMode;
  connected: boolean;
  /** The last RTT measured, whole ms; null before the first. */
  rttMs: number | null;
  /** The open room sent them back to watching: no input in a battle (P's D21). */
  away: boolean;
  /** "Alternar DNA" (P's D18): on unless they keep their pick. */
  alternateDna: boolean;
  /** The admin removed them (P's D22). */
  removed: boolean;
};

/** The room as everyone in it sees it (roomState), no tokens. */
export type RoomView = {
  code: string;
  /** The room's name, or null for one known by its code alone (D54). */
  title: string | null;
  admin: number;
  players: RoomPlayerView[];
  form: RoomForm;
  /** The battle params of the next battle (D20). */
  params: BattleParams;
  score: ScoreRow[];
  phase: RoomPhase;
  /** The room's scored battles so far (plan section 7.2's score). */
  battles: number;
  /** The running (or just ended) battle's number. */
  battle: number | null;
  /** The players training, in id order. */
  training: number[];
  /** Why the admin cannot start now (V-7), or null when a start passes. */
  startIssue: RoomRefusal | null;
  /** The server's open room (P spec section 11, D14). */
  open: boolean;
  /**
   * The open room's own start (P's D15): ms left when sent, or null when
   * none is coming. While a result shows, its time left plus the start's
   * delay (P's D33).
   */
  autoStartMs: number | null;
};

/**
 * Why the room refuses something (plan section 6). `notSeated`,
 * `unknownPlayer`, `noPlace`, `invalidForm`, `invalidName` and `roomClosed`
 * are F2's additions to the plan's list.
 */
export type RoomRefusal =
  | "notAdmin"
  | "placeTaken"
  | "noFreePlace"
  | "dnaLocked"
  | "humanPlaceEmpty"
  | "battleRunning"
  | "noBattle"
  | "arenaDoesNotFit"
  | "invalidParams"
  | "inBattle"
  | "notYourParticipant"
  | "notControlling"
  | "countingDown"
  | "notSeated"
  | "unknownPlayer"
  | "noPlace"
  | "invalidForm"
  | "invalidName"
  | "roomClosed"
  /** The admin cannot remove themselves (P's D22). */
  | "cannotKickAdmin";

/**
 * A player's command to the room (plan section 6's roomCommand). The server
 * checks what is in `setForm` and `setParams` (`invalidForm`,
 * `invalidParams`).
 */
export type RoomCommand =
  | { type: "setMode"; mode: RoomMode }
  | { type: "pickDna"; dna: Dna }
  | { type: "train"; dna: Dna; botDna: Dna }
  | { type: "stopTraining" }
  | { type: "setForm"; form: RoomForm }
  | { type: "seat"; player: number; side: number; place: number }
  | { type: "free"; side: number; place: number }
  /** Locks a human place's DNA to `dna`, or unlocks it (null). */
  | { type: "lock"; side: number; place: number; dna: Dna | null }
  /** A whole battle params file: the rules panel's or an imported one. */
  | { type: "setParams"; params: Record<string, unknown> }
  | { type: "start" }
  | { type: "stop" }
  | { type: "clearScore" }
  | { type: "passAdmin"; to: number }
  /** The admin removes a player from the room for good (P's D22). */
  | { type: "kick"; player: number }
  /** "Alternar DNA" on or off, one's own (P's D18). */
  | { type: "alternateDna"; on: boolean };

// A battle's summary (D19, D26, D32, D33; plan section 5) ----------------------

/** What a participant did in the battle (D26). */
export type Counters = {
  hits: number;
  /** HP it took off others. */
  dealt: number;
  /** HP others took off it. */
  taken: number;
  kills: number;
  deaths: number;
  dodges: number;
  strikes: number;
  charges: number;
  guards: number;
  fans: number;
  /** Parries, the Perfect ones included. */
  parries: number;
  perfectParries: number;
  ripostes: number;
  shadowSteps: number;
  backstabs: number;
};

export type ParticipantSummary = Counters & {
  participant: number;
  side: number;
  name: string;
  dna: Dna;
  /** Who played it; null for a bot. */
  player: number | null;
  outcome: Result["outcome"];
  hp: number;
  maxHp: number;
};

/** A player's RTT while the battle ran (D26, P10), whole ms. */
export type RttSummary = {
  player: number;
  samples: number;
  medianMs: number;
  p95Ms: number;
};

/** A battle that stood out (D32); `tick` is when it was earned. */
export type Badge =
  | { kind: "multiKill"; participant: number; tick: number; count: number }
  | { kind: "loneWinner"; participant: number; tick: number }
  | { kind: "flawless"; side: number; tick: number }
  | { kind: "duelistCombo"; participant: number; tick: number }
  | {
      kind: "oneAgainstMany";
      participant: number;
      tick: number;
      count: number;
    };

/** The badges' thresholds and scores (room params `badges`; D32, D56). */
export type BadgeParams = {
  multiKill: number;
  loneWinnerHpPermille: number;
  flawlessMinPerSide: number;
  oneAgainstManyKills: number;
  /** One against many asks a side that started with this many (D56). */
  oneAgainstManyMinPerSide: number;
  /** What a badge is worth, which orders the session's standouts (D56). */
  scores: {
    multiKill: number;
    oneAgainstMany: number;
    /** On a multi-kill or a one against many, per kill past its threshold. */
    extraKill: number;
    loneWinner: number;
    duelistCombo: number;
    flawless: number;
  };
};

export type MomentKind =
  | "kill"
  | "multiKill"
  | "duelistCombo"
  | "perfectParry"
  | "guardBroken"
  | "backstabKill";

/**
 * A moment of the replay's timeline (D33): `participant` did it (null: a
 * death with no killer), to `target` when there is one.
 */
export type Moment = {
  kind: MomentKind;
  tick: number;
  participant: number | null;
  target?: number;
};

export type BattleSummary = {
  /** The arena's name in the catalog. */
  arena: string;
  winnerSide: number | null;
  /** Ticks stepped: the battle's length. */
  ticks: number;
  /** In the seats' order. */
  participants: ParticipantSummary[];
  /** In player order. */
  rtt: RttSummary[];
  badges: Badge[];
  /** In tick order. */
  moments: Moment[];
  /** The cover's moment (D34): the last kill, or the last tick. */
  coverTick: number;
};

/**
 * A battle with no human in it (P's D34): the open room's bots' battle,
 * recorded as any other and counted apart.
 */
export function botsOnly(
  summary: Pick<BattleSummary, "participants">,
): boolean {
  return summary.participants.every((p) => p.player === null);
}

// The socket's messages (P8, P10) ----------------------------------------------

/** Close codes of /ws/room, in the private range, as the world's. */
export const ROOM_CLOSE = {
  unauthorized: 4401,
  /** The admin removed the player (P's D22): the token is refused for good. */
  removed: 4403,
  noRoom: 4404,
} as const;

/** Server -> client: the first message of a room socket. */
export type RoomWelcomeMessage = {
  type: "roomWelcome";
  protocol: number;
  /** The socket's player. */
  playerId: number;
  /** Every arena a room offers, the six presets first. */
  arenas: RoomArena[];
  presets: RoomPreset[];
  /** The params a new room starts with: the rules panel marks what differs. */
  defaultParams: BattleParams;
  /** The result table's time before everyone is back (D23). */
  resultMs: number;
  /** The pause's countdown, both ways (room params `pause.countdownMs`). */
  pauseCountdownMs: number;
  /**
   * The open room's questionnaire invite after this many battles played
   * (P's D23, room params `open.questionnaireAfter`); null elsewhere.
   */
  questionnaireAfter: number | null;
  /**
   * The open room's start delay after a result (room params
   * `open.startDelayMs`, P's D15, D33); null elsewhere.
   */
  startDelayMs: number | null;
  room: RoomView;
};

/** Server -> client: the whole room, on any change. */
export type RoomStateMessage = { type: "roomState"; room: RoomView };

/** Who plays a participant of a room's battle. */
export type RoomSeat = {
  participant: number;
  side: number;
  place: number;
  /** Null for a bot. */
  player: number | null;
  /** The player's name at the battle's start, or the bot's. */
  name: string;
  /** A bot's difficulty; null for a player's participant. */
  reaction: Reaction | null;
};

/**
 * Server -> client: a battle, or one's training, on screen: once per opening,
 * what never changes in it and the view now, which the frames' deltas build
 * on. The frames are the world's battleFrame, with `battleId` the battle's
 * number and no roster.
 */
export type RoomBattleOpenMessage = {
  type: "roomBattleOpen";
  battle: number;
  /** One's own training: numbered apart from the room's battles. */
  training: boolean;
  arenaName: string;
  arena: Arena;
  params: BattleParams;
  seats: RoomSeat[];
  view: BattleView;
};

export type RoomPauseState = "pausing" | "paused" | "resuming";

/**
 * Server -> client: the pause of the battle on screen, as the world's
 * battleHold with no opening. State null: nothing holds it. `remainingMs` is
 * the countdown left when sent (null while paused, and with state null).
 */
export type RoomHoldMessage = {
  type: "roomHold";
  battle: number;
  state: RoomPauseState | null;
  remainingMs: number | null;
  /** The player who paused it; null with state null. */
  by: number | null;
};

/**
 * Server -> client: a battle ended with this summary. The room's goes to
 * every socket, at the end and after the welcome of a socket that connects
 * later (the last scored battle); a training's only to its player.
 */
export type RoomResultMessage = {
  type: "roomResult";
  battle: number;
  training: boolean;
  summary: BattleSummary;
  /**
   * The room's result time left when sent (P's D29), or null when the room
   * is not showing it (a training's, or an older one's).
   */
  remainingMs: number | null;
};

/** Server -> client, every `pingMs`: answer with a pong of the same `n`. */
export type RoomPingMessage = { type: "ping"; n: number };

/** `tick` is the battle's for a battle input or a pause, else 0. */
export type RoomAckMessage = { type: "ack"; ref: number; tick: number };

export type RoomRejectReason = RoomRefusal | "invalidMessage";

export type RoomRejectMessage = {
  type: "reject";
  ref: number;
  reason: RoomRejectReason;
};

export type RoomServerMessage =
  | RoomWelcomeMessage
  | RoomStateMessage
  | RoomBattleOpenMessage
  | BattleFrameMessage
  | RoomHoldMessage
  | RoomResultMessage
  | RoomPingMessage
  | RoomAckMessage
  | RoomRejectMessage;

// HTTP and the session (P9, P13) -----------------------------------------------

/** POST /api/rooms. */
export type CreateRoomResponse = { code: string; token: string };

/** POST /api/rooms/<code>/players. */
export type JoinRoomResponse = { token: string };

/** The `error` of a refused /api/rooms… request. */
export type RoomHttpError =
  | "invalidRequest"
  | "unauthorized"
  | "unknownRoom"
  | "roomClosed"
  | "unknownBattle"
  /** Another room, open or closed, has the address asked for (D54). */
  | "slugTaken"
  | "invalidSlug"
  /** The asker is seated in the running battle (D34). */
  | "inBattle"
  | "notAdmin"
  /** The server runs one open room: no other room or world (P's D20). */
  | "openMode"
  /** The open room has its most players (P's D20). */
  | "roomFull"
  /** Too many new players from one address in a minute (P's D20). */
  | "tooManyJoins"
  /** The admin removed this player (P's D22). */
  | "removed";

/** A room as its session names it. */
export type RoomSessionRoom = {
  code: string;
  title: string | null;
  /** ISO times; `closedAt` null while the room is open. */
  createdAt: string;
  closedAt: string | null;
  players: { id: number; name: string }[];
  score: ScoreRow[];
};

/** A stored battle without its commands: a card of the session screen. */
export type RoomBattleListing = {
  n: number;
  /** ISO time of the start. */
  startedAt: string;
  summary: BattleSummary;
};

/** GET /api/rooms/<code>/battles/<n>: one battle, replayable. */
export type RoomBattleRecord = RoomBattleListing & {
  /** With its final hash. */
  log: BattleLog;
};

/** GET /api/rooms/<code>/battles: the session screen. */
export type RoomBattlesResponse = {
  room: RoomSessionRoom;
  /** The room params the session screens use (spec section 6). */
  session: {
    momentLeadInMs: number;
    previewSpeed: number;
    badges: BadgeParams;
  };
  /** In battle order. */
  battles: RoomBattleListing[];
};

/** GET /api/rooms/<code>/questions. */
export type RoomQuestionsResponse = { questions: string[] };

/** A room as the lobby lists it (D53). */
export type RoomSummary = {
  code: string;
  title: string | null;
  createdAt: string;
  /** Null while the room is open. */
  closedAt: string | null;
  /** The admin's name. */
  admin: string;
  players: number;
  /** Players connected now; none in a closed room. */
  connected: number;
  /** Stored battles. */
  battles: number;
};

/** GET /api/rooms: the open rooms, then the closed ones with battles. */
export type RoomsResponse = { rooms: RoomSummary[] };

/** One player's answers to the questionnaire (D28), one per question. */
export type RoomAnswers = {
  player: number;
  name: string;
  /** ISO time they were sent. */
  at: string;
  answers: string[];
};

export const SESSION_FORMAT = "geometrix-room-session";

/** The downloaded session (K-3, P13), which `geo battle verify --log` takes. */
export type RoomSessionFile = {
  format: typeof SESSION_FORMAT;
  protocol: number;
  room: RoomSessionRoom;
  /** In battle order. */
  battles: RoomBattleRecord[];
  answers: RoomAnswers[];
};

// A room's code (D54): the address its creator chose, a slug in lower case, or
// else a random one of 12 characters of Crockford's base32 in upper case.

export const ROOM_TITLE_MAX = 48;
export const ROOM_SLUG_MAX = 48;

const RANDOM_CODE = /^[0-9A-HJKMNP-TV-Z]{12}$/i;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const isRandomCode = (code: string): boolean => RANDOM_CODE.test(code);

/** A code as stored, from any case. */
export function canonicalRoomCode(raw: string): string {
  return isRandomCode(raw) ? raw.toUpperCase() : raw.toLowerCase();
}

/**
 * Whether a room may take `slug` as its address. One that reads as a random
 * code is refused, so a code's shape says which it is.
 */
export function isRoomSlug(slug: string): boolean {
  return slug.length <= ROOM_SLUG_MAX && SLUG.test(slug) && !isRandomCode(slug);
}

/** A name as an address: "Final de Sábado!" → "final-de-sabado". */
export function roomSlug(title: string): string {
  return title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, ROOM_SLUG_MAX)
    .replace(/-$/, "");
}

/** Room enough for a side's places before the next side's names start. */
const NAMES_PER_SIDE = 40;

/**
 * A bot's name (D55): one of the world's creep names, its own for each place
 * of a room and the same in every battle there, so the form shows it before
 * the start. The room's code picks where in the list its names begin.
 */
export function botName(code: string, side: number, place: number): string {
  let from = 0;
  for (const c of code) from = (from * 31 + c.charCodeAt(0)) % NAMES.length;
  return nameAt((from + side * NAMES_PER_SIDE + place) % NAMES.length);
}
