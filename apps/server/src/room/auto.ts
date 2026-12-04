// The open room's next battle (M2 friends' playtest spec section 11, D16-D19,
// D31): from the players in "Jogar", one battle with every human on one side
// against bots, the next with the humans spread over the sides; a preset
// drawn among those the humans fit in, kept while they still fit; the places
// left to bots at the normal reaction. With nobody in "Jogar", a bots'
// battle on any preset. Pure: the draw is the caller's.

import { DEFAULT_PRESETS, DNAS, type Dna } from "@geometrix/battle";
import type { Place, RoomForm, RoomPreset } from "@geometrix/protocol";
import { arenaFits, type RoomArena } from "./arenas.ts";

/** Every human on one side, or spread over the sides (D16). */
export type Turn = "together" | "against";

/** A preset arena at its format, e.g. "tres-3x3x3" with three sides of 3. */
export type OpenFormat = { arena: string; sizes: number[] };

/**
 * The formats of the catalog's presets (D17): each one's label ends in its
 * format ("duelo 1x1", "3x3x3"), and it must fit its own arena.
 */
export function openFormats(catalog: readonly RoomArena[]): OpenFormat[] {
  return catalog.flatMap((arena) => {
    const label = /(\d+(?:x\d+)+)$/.exec(arena.label);
    if (label === null) return [];
    const sizes = label[1]!.split("x").map(Number);
    return arenaFits(arena, sizes) ? [{ arena: arena.name, sizes }] : [];
  });
}

/** The turn after `turns` battles with humans: together first (D16, D31). */
export function turnOf(turns: number): Turn {
  return turns % 2 === 0 ? "together" : "against";
}

/** A newcomer's first DNA (D18): the DNAs in turn, by player id. */
export function firstDna(player: number): Dna {
  return DNAS[(player + 1) % DNAS.length]!;
}

/** The DNA after `dna`, for a player who alternates (D18). */
export function nextDna(dna: Dna): Dna {
  return DNAS[(DNAS.indexOf(dna) + 1) % DNAS.length]!;
}

const places = (f: OpenFormat) => f.sizes.reduce((a, b) => a + b, 0);

function fits(f: OpenFormat, humans: number, turn: Turn): boolean {
  return turn === "together"
    ? Math.max(...f.sizes) >= humans
    : f.sizes.length >= 2 && places(f) >= humans;
}

/**
 * The next battle's form for `humans` (in id order, with the DNA each plays),
 * or null with nobody. One human always plays with bots on their side; humans
 * that do not fit one side play spread; past the largest format the latest
 * wait (D16, D17). `keep` is the arena of the form already shown: it stays
 * while the humans still fit it at this turn. `pick(n)` draws in [0, n).
 */
export function autoForm(
  humans: readonly { player: number; dna: Dna }[],
  turn: Turn,
  formats: readonly OpenFormat[],
  pick: (n: number) => number,
  keep: string | null = null,
): RoomForm | null {
  if (humans.length === 0 || formats.length === 0) return null;
  const most = Math.max(...formats.map(places));
  const seated = humans.slice(0, most);
  const n = seated.length;
  let mode: Turn = n === 1 ? "together" : turn;
  let candidates = formats.filter((f) => fits(f, n, mode));
  if (candidates.length === 0 && mode === "together") {
    mode = "against";
    candidates = formats.filter((f) => fits(f, n, mode));
  }
  const format =
    candidates.find((f) => f.arena === keep) ??
    candidates[pick(candidates.length)]!;

  const sides: Place[][] = format.sizes.map(() => []);
  const queue = [...seated];
  const human = (): Place => {
    const { player, dna } = queue.shift()!;
    return { kind: "human", player, dna, locked: false };
  };
  if (mode === "together") {
    const side = pick(format.sizes.length);
    while (queue.length > 0) sides[side]!.push(human());
  } else {
    // Each side's first places before any side's next.
    for (let i = 0; queue.length > 0; i++) {
      for (const [side, size] of format.sizes.entries()) {
        if (i < size && queue.length > 0) sides[side]!.push(human());
      }
    }
  }
  return { sides: withBots(format, sides), arena: format.arena };
}

/**
 * A bots' battle (D31): a preset drawn among all of them, every place a bot
 * as in a humans' form. `pick(n)` draws in [0, n).
 */
export function botsForm(
  formats: readonly OpenFormat[],
  pick: (n: number) => number,
): RoomForm | null {
  if (formats.length === 0) return null;
  const format = formats[pick(formats.length)]!;
  return {
    sides: withBots(
      format,
      format.sizes.map(() => []),
    ),
    arena: format.arena,
  };
}

/** The places left to bots (D19): normal, their DNA's preset, DNAs spread. */
function withBots(format: OpenFormat, sides: Place[][]): Place[][] {
  for (const [side, size] of format.sizes.entries()) {
    while (sides[side]!.length < size) {
      const dna = DNAS[(side + sides[side]!.length) % DNAS.length]!;
      sides[side]!.push({
        kind: "bot",
        dna,
        preset: DEFAULT_PRESETS[dna] as RoomPreset,
        reaction: "normal",
      });
    }
  }
  return sides;
}
