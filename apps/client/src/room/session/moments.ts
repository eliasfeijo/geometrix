// A replay's best moments (M2 combat mode spec S-3, D33; plan section 7.7):
// each one's line in the list, its letter on the timeline and where the
// player jumps to for it, apart from the components so it can be tested.

import type {
  BattleSummary,
  Moment,
  MomentKind,
  RoomArena,
} from "@geometrix/protocol";
import { DNA_GLYPHS } from "../../battle/labels.ts";
import { duration } from "../../format.ts";
import type { Blow, Share } from "../breakdown.ts";
import { badgeName, formatText, summarySizes, winnerText } from "../format.ts";

export const MOMENT_LETTERS: Record<MomentKind, string> = {
  kill: "k",
  perfectParry: "p",
  duelistCombo: "c",
  guardBroken: "g",
  multiKill: "K",
  backstabKill: "b",
};

export const MOMENT_LEGEND =
  "marcas: k kill · p apara perfeita · c combo · g guarda · K triple · b costas";

/** A stretch of a moment's line; `side` colors a creep's name and shape. */
export type MomentPart = {
  text: string;
  side: number | null;
  /** Set on a creep's part, which the pages draw from it. */
  creep?: { name: string; glyph: string; human: boolean };
};

const plain = (text: string): MomentPart => ({ text, side: null });

/** A creep as a moment names it, in its side's color: "Elias ■", "Taro ● bot". */
export function creepPart(
  summary: BattleSummary,
  id: number | undefined,
): MomentPart {
  const p = summary.participants.find((q) => q.participant === id);
  if (p === undefined) return plain("?");
  const glyph = DNA_GLYPHS[p.dna];
  const human = p.player !== null;
  return {
    text: `${p.name} ${glyph}${human ? "" : " bot"}`,
    side: p.side,
    creep: { name: p.name, glyph, human },
  };
}

/** The kills' name of the multi-kill a moment closes: "triple kill". */
function multiKillName(summary: BattleSummary, moment: Moment): string {
  const badge = summary.badges.find(
    (b) => b.kind === "multiKill" && b.participant === moment.participant,
  );
  return badge === undefined ? "multi kill" : badgeName(badge);
}

/** "kill · Elias ■ derruba Taro ● bot" (plan 7.7), in parts. */
export function momentParts(
  summary: BattleSummary,
  moment: Moment,
): MomentPart[] {
  const { kind, participant, target } = moment;
  if (participant === null) {
    return [plain("kill · "), creepPart(summary, target), plain(" caiu")];
  }
  const actor = creepPart(summary, participant);
  const fells = (what: string) => [
    plain(`${what} · `),
    actor,
    plain(" derruba "),
    creepPart(summary, target),
  ];
  const did = (what: string) => [plain(`${what} · `), actor];
  switch (kind) {
    case "kill":
      return fells("kill");
    case "backstabKill":
      return fells("kill pelas costas");
    case "perfectParry":
      return did("apara perfeita");
    case "guardBroken":
      return did("guarda quebrada");
    case "duelistCombo":
      return did("combo do duelista");
    case "multiKill":
      return did(multiKillName(summary, moment));
  }
}

/**
 * The moments the replay is on: the last ones its time reached, together when
 * they share a tick, as [first, last] of the list; null before the first.
 */
export function currentMoments(
  moments: readonly Moment[],
  tick: number,
): [number, number] | null {
  let last = -1;
  while (last + 1 < moments.length && moments[last + 1]!.tick <= tick) last++;
  if (last < 0) return null;
  let first = last;
  while (first > 0 && moments[first - 1]!.tick === moments[last]!.tick) first--;
  return [first, last];
}

export const timeText = (tick: number, ticksPerSecond: number) =>
  duration(tick / ticksPerSecond);

/** Where the player jumps for a moment: the lead-in before it. */
export function jumpTick(
  moment: Pick<Moment, "tick">,
  leadInMs: number,
  ticksPerSecond: number,
): number {
  return Math.max(
    0,
    moment.tick - Math.floor((leadInMs * ticksPerSecond) / 1000),
  );
}

/** A mark's letter, in the color of the side that made the moment. */
export type MarkLetter = { letter: string; side: number | null };

export type Mark = {
  tick: number;
  letters: MarkLetter[];
  /** The tick's moments, for its card. */
  moments: Moment[];
  row: number;
};

/** Marks closer than this share of the timeline go on different rows (‰). */
const MARK_GAP_PERMILLE = 25;
const MARK_ROWS = 3;

/**
 * The timeline's marks: the moments of one tick share one, in their order,
 * and marks too close to read side by side stack in rows.
 */
export function timelineMarks(summary: BattleSummary, ticks: number): Mark[] {
  const marks: Mark[] = [];
  for (const moment of summary.moments) {
    const letter = MOMENT_LETTERS[moment.kind];
    // Who made it; a fall with no one behind it goes by who fell.
    const { side } = creepPart(summary, moment.participant ?? moment.target);
    let mark = marks.at(-1);
    if (mark?.tick !== moment.tick) {
      mark = { tick: moment.tick, letters: [], moments: [], row: 0 };
      marks.push(mark);
    }
    mark.moments.push(moment);
    if (!mark.letters.some((l) => l.letter === letter && l.side === side)) {
      mark.letters.push({ letter, side });
    }
  }
  const gap = (ticks * MARK_GAP_PERMILLE) / 1000;
  /** The tick of the last mark of each row. */
  const taken: number[] = [];
  for (const mark of marks) {
    let row = 0;
    while (row < MARK_ROWS - 1 && mark.tick - (taken[row] ?? -gap) < gap) row++;
    mark.row = row;
    taken[row] = mark.tick;
  }
  return marks;
}

/** "24 de dano, pelas costas". */
export function blowText(blow: Pick<Blow, "damage" | "backstab">): string {
  return `${blow.damage} de dano${blow.backstab ? ", pelas costas" : ""}`;
}

/** "96 em 4 golpes (1 pelas costas)". */
export function shareText(share: Share): string {
  const hits = share.hits === 1 ? "1 golpe" : `${share.hits} golpes`;
  const back =
    share.backstabs === 0 ? "" : ` (${share.backstabs} pelas costas)`;
  return `${share.damage} em ${hits}${back}`;
}

/** "Batalha #7 · 3 × 3 · arena 3x3 · 1:42 · venceu o lado A". */
export function replayTitle(
  n: number,
  summary: BattleSummary,
  arenas: readonly RoomArena[],
  ticksPerSecond: number,
): string {
  // A closed room sends no catalog: the arena goes by its name.
  const arena =
    arenas.find((a) => a.name === summary.arena)?.label ?? summary.arena;
  return [
    `Batalha #${n}`,
    formatText(summarySizes(summary)),
    `arena ${arena}`,
    timeText(summary.ticks, ticksPerSecond),
    winnerText(summary.winnerSide),
  ].join(" · ");
}
