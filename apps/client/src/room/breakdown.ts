// Who did what to whom in a battle (M2 combat mode spec D49): the hits and the
// falls its events tell, and what the result table's order and cards read from
// them. Pure; apart from the components so it can be tested.

import type { BattleEvent } from "@geometrix/battle";
import type { BattleSummary, ParticipantSummary } from "@geometrix/protocol";

export type Blow = {
  tick: number;
  by: number;
  target: number;
  damage: number;
  backstab: boolean;
};

export type Fall = { tick: number; victim: number; by: number | null };

export type Tally = { blows: readonly Blow[]; falls: readonly Fall[] };

export const EMPTY_TALLY: Tally = { blows: [], falls: [] };

/** The tally with these events' hits and falls; itself when they have none. */
export function tallied(tally: Tally, events: readonly BattleEvent[]): Tally {
  const blows: Blow[] = [];
  const falls: Fall[] = [];
  for (const e of events) {
    if (e.type === "hit") {
      blows.push({
        tick: e.tick,
        by: e.by.id,
        target: e.target.id,
        damage: e.damage,
        backstab: e.backstab === true,
      });
    } else if (e.type === "died") {
      falls.push({
        tick: e.tick,
        victim: e.participant.id,
        by: e.by?.id ?? null,
      });
    }
  }
  if (blows.length === 0 && falls.length === 0) return tally;
  return {
    blows: [...tally.blows, ...blows],
    falls: [...tally.falls, ...falls],
  };
}

/** What one participant did to, or took from, another. */
export type Share = {
  other: number;
  damage: number;
  hits: number;
  backstabs: number;
};

function shares(blows: readonly Blow[], other: (b: Blow) => number): Share[] {
  const found = new Map<number, Share>();
  for (const blow of blows) {
    const id = other(blow);
    let share = found.get(id);
    if (share === undefined) {
      share = { other: id, damage: 0, hits: 0, backstabs: 0 };
      found.set(id, share);
    }
    share.damage += blow.damage;
    share.hits += 1;
    if (blow.backstab) share.backstabs += 1;
  }
  return [...found.values()].sort(
    (a, b) => b.damage - a.damage || a.other - b.other,
  );
}

/** The damage a participant dealt, by who took it, the most first. */
export const dealtTo = (tally: Tally, id: number) =>
  shares(
    tally.blows.filter((b) => b.by === id),
    (b) => b.target,
  );

/** The damage a participant took, by who dealt it, the most first. */
export const takenFrom = (tally: Tally, id: number) =>
  shares(
    tally.blows.filter((b) => b.target === id),
    (b) => b.by,
  );

export const blowsOn = (tally: Tally, id: number) =>
  tally.blows.filter((b) => b.target === id);

export const killsOf = (tally: Tally, id: number) =>
  tally.falls.filter((f) => f.by === id);

/** The blow that felled a participant: the last it took by its fall's tick. */
export function finalBlow(tally: Tally, id: number): Blow | null {
  const fall = tally.falls.find((f) => f.victim === id);
  if (fall === undefined) return null;
  return (
    blowsOn(tally, id)
      .filter((b) => b.tick <= fall.tick)
      .at(-1) ?? null
  );
}

/** When a participant fell, or null while it stood to the end. */
export function fallTick(summary: BattleSummary, id: number): number | null {
  const fall = summary.moments.find(
    (m) => m.kind === "kill" && m.target === id,
  );
  return fall?.tick ?? null;
}

/**
 * D49: the table's order, who survived longest first; then by kills, by damage
 * dealt and by id.
 */
export function ranked(summary: BattleSummary): ParticipantSummary[] {
  const stood = (p: ParticipantSummary) =>
    fallTick(summary, p.participant) ?? Number.MAX_SAFE_INTEGER;
  return [...summary.participants].sort(
    (a, b) =>
      stood(b) - stood(a) ||
      b.kills - a.kills ||
      b.dealt - a.dealt ||
      a.participant - b.participant,
  );
}
