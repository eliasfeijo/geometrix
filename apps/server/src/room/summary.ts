// A room battle's summary (M2 combat mode spec D19, D26, D32, D33; plan
// section 5, P12), computed once at its end from its seats and every event
// it emitted: per participant the counters the CLI's kit-uses.ts maps from
// the same events, the RTT per player, the badges and the moments, and the
// cover's tick. Pure; tested against hand-built events.
//
// F3 moves BattleSummary and what it holds into the protocol (the session
// screens read them); F4 stores it with the battle.

import type { BattleEvent, Dna, Result } from "@geometrix/battle";
import type { BattleSeat } from "./battle.ts";
import type { ScoreInput } from "./model.ts";
import type { RoomParams } from "./params.ts";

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

export type SummaryInput = {
  seats: readonly BattleSeat[];
  events: readonly BattleEvent[];
  rtt: ReadonlyMap<number, readonly number[]>;
  badges: RoomParams["badges"];
};

const ZERO: Counters = {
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

/** The participant's counter an event adds one to, as kit-uses.ts maps it. */
const COUNTED: Partial<Record<BattleEvent["type"], keyof Counters>> = {
  dodge: "dodges",
  strike: "strikes",
  charge: "charges",
  fan: "fans",
  riposte: "ripostes",
  shadowStep: "shadowSteps",
  parried: "parries",
};

/** The value at `share`‰ of sorted `values` (nearest rank). */
function rank(sorted: readonly number[], share: number): number {
  const at = Math.ceil((sorted.length * share) / 1000) - 1;
  return sorted[Math.max(0, at)]!;
}

function rttOf(rtt: SummaryInput["rtt"]): RttSummary[] {
  return [...rtt.entries()]
    .filter(([, samples]) => samples.length > 0)
    .sort(([a], [b]) => a - b)
    .map(([player, samples]) => {
      const sorted = samples.map((s) => Math.round(s)).sort((a, b) => a - b);
      return {
        player,
        samples: sorted.length,
        medianMs: rank(sorted, 500),
        p95Ms: rank(sorted, 950),
      };
    });
}

/** The duelist's combo: parry, riposte, shadow step, a killing backstab. */
const COMBO_STEPS = ["parried", "riposte", "shadowStep"] as const;

/**
 * The summary of an ended battle (plan section 5). Throws when `events` has
 * no `ended`.
 */
export function summarize(input: SummaryInput): BattleSummary {
  const { seats, events, badges: thresholds } = input;
  const ended = events.find((e) => e.type === "ended");
  if (ended === undefined || ended.type !== "ended") {
    throw new Error("summarize: the battle has not ended");
  }
  const counters = new Map<number, Counters>(
    seats.map((s) => [s.participant, { ...ZERO }]),
  );
  const add = (id: number, key: keyof Counters, n = 1) => {
    const c = counters.get(id);
    if (c !== undefined) c[key] += n;
  };
  const sideOf = new Map(seats.map((s) => [s.participant, s.side]));
  const alive = new Set(seats.map((s) => s.participant));
  const aliveOn = (side: number) =>
    [...alive].filter((id) => sideOf.get(id) === side).length;
  const moments: Moment[] = [];
  const badges: Badge[] = [];
  /** Kills of each participant, with the last one's tick. */
  const kills = new Map<number, { count: number; tick: number }>();
  /** Kills made while the last of its side. */
  const lone = new Map<number, { count: number; tick: number }>();
  /** The last hit each target took this tick: who, and whether from behind. */
  const lastHit = new Map<
    number,
    { tick: number; by: number; backstab: boolean }
  >();
  /** How far each participant is in the duelist's combo. */
  const combo = new Map<number, number>();
  let coverTick = ended.tick;

  for (const event of events) {
    switch (event.type) {
      case "hit":
        add(event.by.id, "hits");
        add(event.by.id, "dealt", event.damage);
        add(event.target.id, "taken", event.damage);
        if (event.backstab === true) add(event.by.id, "backstabs");
        lastHit.set(event.target.id, {
          tick: event.tick,
          by: event.by.id,
          backstab: event.backstab === true,
        });
        break;
      case "perfectParry":
        add(event.participant.id, "parries");
        add(event.participant.id, "perfectParries");
        moments.push({
          kind: "perfectParry",
          tick: event.tick,
          participant: event.participant.id,
          target: event.from.id,
        });
        break;
      case "guard":
        if (event.up) add(event.participant.id, "guards");
        break;
      case "guardBroken":
        moments.push({
          kind: "guardBroken",
          tick: event.tick,
          participant: event.by.id,
          target: event.participant.id,
        });
        break;
      case "died": {
        const victim = event.participant.id;
        const by = event.by?.id ?? null;
        add(victim, "deaths");
        coverTick = event.tick;
        moments.push({
          kind: "kill",
          tick: event.tick,
          participant: by,
          target: victim,
        });
        if (by !== null) {
          add(by, "kills");
          const k = kills.get(by) ?? { count: 0, tick: 0 };
          kills.set(by, { count: k.count + 1, tick: event.tick });
          const bySide = sideOf.get(by);
          if (
            bySide !== undefined &&
            bySide !== event.participant.side &&
            alive.has(by) &&
            aliveOn(bySide) === 1
          ) {
            const l = lone.get(by) ?? { count: 0, tick: 0 };
            lone.set(by, { count: l.count + 1, tick: event.tick });
          }
          const hit = lastHit.get(victim);
          if (
            hit !== undefined &&
            hit.tick === event.tick &&
            hit.by === by &&
            hit.backstab
          ) {
            moments.push({
              kind: "backstabKill",
              tick: event.tick,
              participant: by,
              target: victim,
            });
            if (combo.get(by) === COMBO_STEPS.length) {
              combo.set(by, 0);
              badges.push({
                kind: "duelistCombo",
                participant: by,
                tick: event.tick,
              });
              moments.push({
                kind: "duelistCombo",
                tick: event.tick,
                participant: by,
              });
            }
          }
        }
        alive.delete(victim);
        break;
      }
      default: {
        const key = COUNTED[event.type];
        if (key !== undefined && "participant" in event) {
          add(event.participant.id, key);
        }
      }
    }
    // The combo's steps, in order, by one triangle.
    if (
      "participant" in event &&
      event.participant.dna === "triangle" &&
      event.type !== "died"
    ) {
      const id = event.participant.id;
      const step = combo.get(id) ?? 0;
      const type = event.type === "perfectParry" ? "parried" : event.type;
      if (step < COMBO_STEPS.length && type === COMBO_STEPS[step]) {
        combo.set(id, step + 1);
      }
    }
  }

  const seatOf = new Map(seats.map((s) => [s.participant, s]));
  for (const [participant, k] of kills) {
    const player = seatOf.get(participant)?.player ?? null;
    if (player === null) continue;
    if (k.count < thresholds.multiKill) continue;
    badges.push({
      kind: "multiKill",
      participant,
      tick: k.tick,
      count: k.count,
    });
    moments.push({ kind: "multiKill", tick: k.tick, participant });
  }
  for (const [participant, l] of lone) {
    if (l.count < thresholds.oneAgainstManyKills) continue;
    badges.push({
      kind: "oneAgainstMany",
      participant,
      tick: l.tick,
      count: l.count,
    });
  }
  const { winnerSide, results } = ended;
  if (winnerSide !== null) {
    const standing = results.filter(
      (r) => r.participant.side === winnerSide && r.outcome === "won",
    );
    const last = standing[0];
    if (
      standing.length === 1 &&
      last !== undefined &&
      last.hp * 1000 <= last.maxHp * thresholds.loneWinnerHpPermille
    ) {
      badges.push({
        kind: "loneWinner",
        participant: last.participant.id,
        tick: ended.tick,
      });
    }
    const sides = new Set(seats.map((s) => s.side));
    const bigEnough = [...sides].every(
      (side) =>
        seats.filter((s) => s.side === side).length >=
        thresholds.flawlessMinPerSide,
    );
    const lost = events.some(
      (e) => e.type === "died" && e.participant.side === winnerSide,
    );
    if (bigEnough && !lost) {
      badges.push({ kind: "flawless", side: winnerSide, tick: ended.tick });
    }
  }

  const participants = seats.map((seat): ParticipantSummary => {
    const result = results.find((r) => r.participant.id === seat.participant);
    if (result === undefined) {
      throw new Error(`summarize: no result for ${seat.participant}`);
    }
    return {
      participant: seat.participant,
      side: seat.side,
      name: result.participant.name,
      dna: result.participant.dna,
      player: seat.player,
      outcome: result.outcome,
      hp: result.hp,
      maxHp: result.maxHp,
      ...counters.get(seat.participant)!,
    };
  });

  return {
    winnerSide,
    ticks: ended.tick + 1,
    participants,
    rtt: rttOf(input.rtt),
    badges: badges.sort((a, b) => a.tick - b.tick),
    moments: moments.sort((a, b) => a.tick - b.tick),
    coverTick,
  };
}

/** What the score takes from a summary (D19). */
export function scoreInput(summary: BattleSummary): ScoreInput {
  return {
    winnerSide: summary.winnerSide,
    participants: summary.participants.map((p) => ({
      side: p.side,
      kills: p.kills,
      deaths: p.deaths,
    })),
  };
}
