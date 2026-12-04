// The room's params (M2 combat mode spec section 6, plan section 3, P6): its
// operating times, the badge thresholds, the session screens' numbers, the
// open room's (P spec section 11) and a partial override of the battle params. They live in params/room.json
// (GEO_ROOM_PARAMS). Every leaf is a non-negative integer; unknown keys are
// refused.

import type { BadgeParams } from "@geometrix/protocol";
import { readFileSync } from "node:fs";
import { parseBattleParams, type BattleParams } from "@geometrix/battle";

export type RoomParams = {
  /**
   * Battle params the room changes, applied over the server's
   * (GEO_BATTLE_PARAMS) and validated with them: only what differs.
   */
  battle: Record<string, unknown>;
  /** The humans' pause: the room's copy of the world's `battle.hold`. */
  pause: { countdownMs: number };
  /** Real milliseconds. */
  times: {
    adminHandoverMs: number;
    emptyRoomMs: number;
    resultMs: number;
    pingMs: number;
    /** A socket that answers no ping for this long is closed (spec D36). */
    pingTimeoutMs: number;
  };
  /** The thresholds and scores of the session's badges (spec D32, D56). */
  badges: BadgeParams;
  session: { momentLeadInMs: number; previewSpeed: number };
  /** The open room (P spec section 11), all provisional. */
  open: {
    /** From the room's return from a result to its own next start (D15). */
    startDelayMs: number;
    /** Players the open room takes, the removed ones included (D20). */
    maxPlayers: number;
    /** New players per visitor's address per minute (D20). */
    joinsPerMinute: number;
    /** Battles played before the questionnaire's invite (D23). */
    questionnaireAfter: number;
  };
};

type Leaf = { readonly min: number; readonly max?: number };
type Schema = { readonly [key: string]: Leaf | Schema };

const nonNegative: Leaf = { min: 0 };
const positive: Leaf = { min: 1 };

const schema: { readonly [key: string]: Schema } = {
  pause: { countdownMs: positive },
  times: {
    adminHandoverMs: positive,
    emptyRoomMs: positive,
    resultMs: nonNegative,
    pingMs: positive,
    pingTimeoutMs: positive,
  },
  badges: {
    // Two kills are the first that are more than one.
    multiKill: { min: 2 },
    loneWinnerHpPermille: { min: 1, max: 1000 },
    flawlessMinPerSide: positive,
    oneAgainstManyKills: positive,
    oneAgainstManyMinPerSide: positive,
    scores: {
      multiKill: positive,
      oneAgainstMany: positive,
      extraKill: nonNegative,
      loneWinner: positive,
      duelistCombo: positive,
      flawless: positive,
    },
  },
  session: { momentLeadInMs: nonNegative, previewSpeed: positive },
  open: {
    startDelayMs: nonNegative,
    maxPlayers: { min: 2 },
    joinsPerMinute: positive,
    questionnaireAfter: positive,
  },
};

export class RoomParamsError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(`invalid room params: ${issues.join("; ")}`);
    this.name = "RoomParamsError";
    this.issues = issues;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLeaf(node: Leaf | Schema): node is Leaf {
  return typeof (node as Leaf).min === "number";
}

function checkNode(
  node: Schema,
  value: Record<string, unknown>,
  path: string,
  issues: string[],
): void {
  for (const [key, child] of Object.entries(node)) {
    const childPath = `${path}${key}`;
    const childValue = value[key];
    if (childValue === undefined) {
      issues.push(`${childPath}: missing`);
    } else if (isLeaf(child)) {
      if (!Number.isSafeInteger(childValue)) {
        issues.push(`${childPath}: expected an integer`);
      } else if ((childValue as number) < child.min) {
        issues.push(`${childPath}: must be >= ${child.min}`);
      } else if (
        child.max !== undefined &&
        (childValue as number) > child.max
      ) {
        issues.push(`${childPath}: must be <= ${child.max}`);
      }
    } else if (!isRecord(childValue)) {
      issues.push(`${childPath}: expected an object`);
    } else {
      checkNode(child, childValue, `${childPath}.`, issues);
    }
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(node, key)) issues.push(`${path}${key}: unknown`);
  }
}

/**
 * Validates untrusted input (parsed JSON) and returns typed room params. The
 * battle override is only checked to be an object here: what is in it is
 * validated over the server's battle params, by roomBattleParams.
 */
export function parseRoomParams(input: unknown): RoomParams {
  if (!isRecord(input))
    throw new RoomParamsError(["params: expected an object"]);
  const issues: string[] = [];
  const { battle, ...rest } = input;
  if (battle === undefined) issues.push("battle: missing");
  else if (!isRecord(battle)) issues.push("battle: expected an object");
  checkNode(schema, rest, "", issues);
  if (issues.length > 0) throw new RoomParamsError(issues);
  const params = input as RoomParams;
  // A pong cannot come back before its ping goes out.
  if (params.times.pingTimeoutMs <= params.times.pingMs) {
    throw new RoomParamsError(["times.pingTimeoutMs: must be > times.pingMs"]);
  }
  return params;
}

export function loadRoomParams(file: string | URL): RoomParams {
  return parseRoomParams(JSON.parse(readFileSync(file, "utf8")));
}

/** `override` over `base`: objects merge key by key, anything else replaces. */
function merged(base: unknown, override: unknown): unknown {
  if (!isRecord(base) || !isRecord(override)) return override;
  const entries = new Map(Object.entries(base));
  for (const [key, value] of Object.entries(override)) {
    entries.set(
      key,
      entries.has(key) ? merged(entries.get(key), value) : value,
    );
  }
  return Object.fromEntries(entries);
}

/**
 * The battle params a new room starts with (P6): the server's with the room's
 * override, validated whole (a BattleParamsError says what is wrong, an
 * unknown key included). Neither input is changed.
 */
export function roomBattleParams(
  base: BattleParams,
  room: RoomParams,
): BattleParams {
  return structuredClone(parseBattleParams(merged(base, room.battle)));
}
