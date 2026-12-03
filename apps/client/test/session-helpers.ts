// A session's stored battles as the client tests build them.

import {
  createBattle,
  createLog,
  DEFAULT_PRESETS,
  presetGambits,
  serializeBattle,
  stepLogged,
  type BattleLog,
  type BattleSetup,
  type BattleState,
  type Dna,
  type ParticipantSetup,
} from "@geometrix/battle";
import type {
  Badge,
  BattleSummary,
  ParticipantSummary,
  RoomBattleListing,
} from "@geometrix/protocol";
import big from "../../../params/arenas/room/5x5.txt?raw";
import { sha256Hex } from "../src/hash.ts";
import { PARAMS } from "./room-helpers.ts";

function participant(
  id: number,
  side: number,
  player: number | null,
): ParticipantSummary {
  return {
    participant: id,
    side,
    name: player === null ? "Círculo (bot)" : "Elias",
    dna: player === null ? "circle" : "square",
    player,
    outcome: side === 0 ? "won" : "died",
    hp: side === 0 ? 50 : 0,
    maxHp: 100,
    hits: 0,
    dealt: 0,
    taken: 0,
    kills: 0,
    deaths: 0,
    dodges: 0,
    strikes: 0,
    charges: 0,
    guards: 0,
    fans: 0,
    parries: 0,
    perfectParries: 0,
    ripostes: 0,
    shadowSteps: 0,
    backstabs: 0,
  };
}

/** A duel's card: Elias (side A) beat a bot, with these badges. */
export function listing(n: number, badges: Badge[]): RoomBattleListing {
  const summary: BattleSummary = {
    arena: "duelo-1x1",
    winnerSide: 0,
    ticks: 2040,
    participants: [participant(1, 0, 1), participant(2, 1, null)],
    rtt: [],
    badges,
    moments: [],
    coverTick: 2039,
  };
  return { n, startedAt: "2026-12-03T10:00:00.000Z", summary };
}

const FIVE_ROWS = big.trimEnd().split("\n");

function bot(name: string, dna: Dna): ParticipantSetup {
  return {
    name,
    dna,
    hp: 200,
    maxHp: 200,
    carry: { materia: 0, cristal: 0 },
    capacity: 10,
    gambits: presetGambits(DEFAULT_PRESETS[dna]),
    reaction: "hard",
  };
}

export type PlayedBattle = { log: BattleLog; end: BattleState };

/**
 * A 5 × 5 of bots played to its end and logged, with its hash, as the server
 * stores a room's battle.
 */
export async function playedBattle(seed = 3): Promise<PlayedBattle> {
  const dnas: Dna[] = ["square", "triangle", "circle", "square", "triangle"];
  const side = (letter: string) => dnas.map((d, i) => bot(`${letter}${i}`, d));
  const setup: BattleSetup = {
    rule: "grid",
    arena: FIVE_ROWS,
    seed,
    sides: [side("a"), side("b")],
  };
  const state = createBattle(setup, PARAMS);
  const log = createLog(setup, PARAMS);
  // A command on the way, as a player's: refused or not, the replay repeats it.
  while (state.ended === null) {
    const commands =
      state.tick === 40
        ? [{ type: "control", participant: 1, controller: "gambits" }]
        : [];
    stepLogged(state, log, commands);
  }
  log.finalHash = await sha256Hex(serializeBattle(state));
  return { log, end: state };
}
