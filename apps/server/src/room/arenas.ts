// The room's arenas (M2 combat mode spec D17, D18; plan section 3, P5): the
// six closed files of params/arenas/room, and the lab's three closed at load,
// so an edit in the lab's reaches the room. The catalog is built once; the
// client gets it from the room and never reads arena files.

import { readFileSync } from "node:fs";
import { parseArena } from "@geometrix/battle";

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

const ARENAS_DIR = new URL("../../../../params/arenas/", import.meta.url);

type Source = { name: string; label: string; file: string; lab: boolean };

const room = (name: string, label: string): Source => ({
  name,
  label,
  file: `room/${name}.txt`,
  lab: false,
});

const lab = (name: string): Source => ({
  name,
  label: name,
  file: `${name}.txt`,
  lab: true,
});

const SOURCES: readonly Source[] = [
  room("duelo-1x1", "duelo 1x1"),
  room("3x3", "3x3"),
  room("5x5", "5x5"),
  room("tres-1x1x1", "1x1x1"),
  room("tres-3x3x3", "3x3x3"),
  room("tres-5x5x5", "5x5x5"),
  lab("aberta"),
  lab("pedras"),
  lab("corredor"),
];

/**
 * The arena with its whole outer ring turned to rock: no exit, so nobody can
 * escape by the edge (D18). The rows are left as they are.
 */
export function closeRing(rows: readonly string[]): string[] {
  return rows.map((row, y) => {
    if (y === 0 || y === rows.length - 1) return "#".repeat(row.length);
    return `#${row.slice(1, -1)}#`;
  });
}

function readRows(file: string): string[] {
  return readFileSync(new URL(file, ARENAS_DIR), "utf8")
    .trimEnd()
    .split("\n")
    .map((row) => row.trimEnd());
}

function entryOf(source: Source): RoomArena {
  const read = readRows(source.file);
  const rows = source.lab ? closeRing(read) : read;
  const arena = parseArena(rows);
  return {
    name: source.name,
    label: source.label,
    width: arena.width,
    height: arena.height,
    zones: arena.entries.length,
    smallestZone: Math.min(...arena.entries.map((e) => e.cells.length)),
    rows,
  };
}

/** Every arena a room offers, the six presets first. */
export function arenaCatalog(): RoomArena[] {
  return SOURCES.map(entryOf);
}

/**
 * Whether a form fits the arena (V-7): a zone for each side, each with a cell
 * for every place of the side. `places` has the number of places per side.
 */
export function arenaFits(
  arena: Pick<RoomArena, "zones" | "smallestZone">,
  places: readonly number[],
): boolean {
  return (
    places.length <= arena.zones && places.every((n) => n <= arena.smallestZone)
  );
}
