// A session's stored battles as the client tests build them.

import type {
  Badge,
  BattleSummary,
  ParticipantSummary,
  RoomBattleListing,
} from "@geometrix/protocol";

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
