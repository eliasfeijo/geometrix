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

/** A creep as a moment names it: its player's name, or "bot". */
function who(summary: BattleSummary, id: number): string {
  const p = summary.participants.find((q) => q.participant === id);
  if (p === undefined) return "?";
  return p.player === null ? "bot" : p.name;
}

function glyph(summary: BattleSummary, id: number | undefined): string {
  const p = summary.participants.find((q) => q.participant === id);
  return p === undefined ? "?" : DNA_GLYPHS[p.dna];
}

/** The kills' name of the multi-kill a moment closes: "triple kill". */
function multiKillName(summary: BattleSummary, moment: Moment): string {
  const badge = summary.badges.find(
    (b) => b.kind === "multiKill" && b.participant === moment.participant,
  );
  return badge === undefined ? "multi kill" : badgeName(badge);
}

/** "kill · Elias ■ derruba ●" (plan 7.7). */
export function momentText(summary: BattleSummary, moment: Moment): string {
  const { kind, participant, target } = moment;
  if (participant === null) return `kill · ${glyph(summary, target)} caiu`;
  const actor = `${who(summary, participant)} ${glyph(summary, participant)}`;
  switch (kind) {
    case "kill":
      return `kill · ${actor} derruba ${glyph(summary, target)}`;
    case "backstabKill":
      return `kill pelas costas · ${actor} derruba ${glyph(summary, target)}`;
    case "perfectParry":
      return `apara perfeita · ${actor}`;
    case "guardBroken":
      return `guarda quebrada · ${actor}`;
    case "duelistCombo":
      return `combo do duelista · ${actor}`;
    case "multiKill":
      return `${multiKillName(summary, moment)} · ${actor}`;
  }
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

export type Mark = { tick: number; letters: string; row: number };

/** Marks closer than this share of the timeline go on different rows (‰). */
const MARK_GAP_PERMILLE = 25;
const MARK_ROWS = 3;

/**
 * The timeline's marks: the moments of one tick share one, in their order,
 * and marks too close to read side by side stack in rows.
 */
export function timelineMarks(
  moments: readonly Moment[],
  ticks: number,
): Mark[] {
  const marks: Mark[] = [];
  for (const moment of moments) {
    const letter = MOMENT_LETTERS[moment.kind];
    const last = marks.at(-1);
    if (last?.tick !== moment.tick) {
      marks.push({ tick: moment.tick, letters: letter, row: 0 });
    } else if (!last.letters.includes(letter)) {
      last.letters += letter;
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
