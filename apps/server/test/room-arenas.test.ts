import { readFileSync } from "node:fs";
import {
  createBattle,
  defaultGambits,
  DNAS,
  isExit,
  parseArena,
  stepsFrom,
  type Arena,
  type ParticipantSetup,
} from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import {
  arenaCatalog,
  arenaFits,
  closeRing,
  drawZones,
  type RoomArena,
} from "../src/room/arenas.ts";
import { testBattleParams } from "./helpers.ts";

const catalog = arenaCatalog();
const byName = new Map(catalog.map((a) => [a.name, a]));

/** Each preset's size (spec section 6), zones and the places of its format. */
const PRESETS: [string, number, number, number, number[]][] = [
  ["duelo-1x1", 25, 17, 2, [1, 1]],
  ["3x3", 37, 23, 2, [3, 3]],
  ["5x5", 45, 29, 2, [5, 5]],
  ["tres-1x1x1", 29, 29, 3, [1, 1, 1]],
  ["tres-3x3x3", 41, 41, 3, [3, 3, 3]],
  ["tres-5x5x5", 51, 51, 4, [5, 5, 5, 5]],
];

function fighters(count: number): ParticipantSetup[] {
  return Array.from({ length: count }, (_, i) => {
    const dna = DNAS[i % DNAS.length]!;
    return {
      name: `${dna} ${i}`,
      dna,
      hp: 100,
      maxHp: 100,
      carry: { materia: 0, cristal: 0 },
      capacity: 10,
      gambits: defaultGambits(dna),
      reaction: "hard",
    };
  });
}

/** No exit, and every floor cell reachable from every spawn zone. */
function expectClosedAndConnected(arena: Arena): void {
  const floor = arena.rock.flatMap((rock, cell) => (rock === 1 ? [] : [cell]));
  expect(floor.filter((cell) => isExit(arena, cell))).toEqual([]);
  for (const entry of arena.entries) {
    const steps = stepsFrom(arena, entry.cells);
    expect(floor.filter((cell) => steps[cell] === -1)).toEqual([]);
  }
}

describe("the catalog", () => {
  test("has the six presets and the lab's three closed", () => {
    expect(catalog.map((a) => a.name)).toEqual([
      ...PRESETS.map(([name]) => name),
      "aberta",
      "pedras",
      "corredor",
    ]);
    expect(new Set(catalog.map((a) => a.label)).size).toBe(catalog.length);
  });

  test.each(PRESETS)(
    "%s is %i x %i, closed, and spawns its format",
    (name, width, height, zones, places) => {
      const arena = byName.get(name)!;
      const cells = places[0]!;
      expect(arena).toMatchObject({
        width,
        height,
        zones,
        smallestZone: cells,
      });
      expectClosedAndConnected(parseArena(arena.rows));
      expect(arenaFits(arena, places)).toBe(true);
      const state = createBattle(
        {
          rule: "grid",
          arena: arena.rows,
          seed: 7,
          sides: places.map(fighters),
        },
        testBattleParams(),
      );
      expect(state.participants).toHaveLength(places.length * cells);
    },
  );

  test.each(["aberta", "pedras", "corredor"])(
    "the lab's %s is its own file with the ring closed",
    (name) => {
      const arena = byName.get(name)!;
      const file = readFileSync(
        new URL(`../../../params/arenas/${name}.txt`, import.meta.url),
        "utf8",
      )
        .trimEnd()
        .split("\n");
      expect(arena.rows).toEqual(closeRing(file));
      expect(arena).toMatchObject({ zones: 4, smallestZone: 15 });
      expectClosedAndConnected(parseArena(arena.rows));
    },
  );

  // Two sides mirror both ways; three sides left to right (the zones apart).
  test("the presets' rocks favor no side by position", () => {
    for (const [name, , , zones] of PRESETS) {
      const rock = (byName.get(name) as RoomArena).rows.map((row) =>
        row.replace(/[^#]/g, "."),
      );
      expect(rock.map((row) => [...row].reverse().join(""))).toEqual(rock);
      if (zones === 2) expect([...rock].reverse()).toEqual(rock);
    }
  });
});

describe("closeRing", () => {
  test("turns the outer ring to rock and keeps the rest", () => {
    expect(closeRing([".....", ".1.2.", ".#...", "....."])).toEqual([
      "#####",
      "#1.2#",
      "##..#",
      "#####",
    ]);
  });
});

describe("the fit rule", () => {
  const arena = { zones: 3, smallestZone: 3 };
  test("a zone per side and a cell per place", () => {
    expect(arenaFits(arena, [1, 1])).toBe(true);
    expect(arenaFits(arena, [3, 1, 2])).toBe(true);
    expect(arenaFits(arena, [1, 1, 1, 1])).toBe(false);
    expect(arenaFits(arena, [4, 1])).toBe(false);
  });

  test("the presets take the formats of the plan's table", () => {
    const fitting = (places: number[]) =>
      catalog.slice(0, 6).flatMap((a) => (arenaFits(a, places) ? a.name : []));
    expect(fitting([1, 1])).toHaveLength(6);
    expect(fitting([3, 3])).toEqual(["3x3", "5x5", "tres-3x3x3", "tres-5x5x5"]);
    expect(fitting([5, 5])).toEqual(["5x5", "tres-5x5x5"]);
    expect(fitting([1, 1, 1])).toEqual([
      "tres-1x1x1",
      "tres-3x3x3",
      "tres-5x5x5",
    ]);
    expect(fitting([5, 5, 5, 5])).toEqual(["tres-5x5x5"]);
  });
});

describe("three-side zones (D37)", () => {
  /** Where each side's zone is, as the cells of its first glyph. */
  const zonesOf = (rows: readonly string[]) =>
    parseArena(rows).entries.map((e) => e.cells.join(","));

  test("two sides keep the arena as drawn", () => {
    const { rows } = arenaCatalog().find((a) => a.name === "3x3")!;
    for (let seed = 0; seed < 50; seed++) {
      expect(drawZones(rows, 2, seed)).toEqual(rows);
    }
  });

  test.each([
    ["tres-1x1x1", 3],
    ["tres-3x3x3", 3],
    ["tres-5x5x5", 3],
    ["tres-5x5x5", 4],
  ])("%s with %i sides: no zone is fixed to a side", (name, sides) => {
    const { rows } = arenaCatalog().find((a) => a.name === name)!;
    const drawn = zonesOf(rows);
    const seeds = 600;
    // times[side][zone]
    const times = Array.from({ length: sides }, () =>
      new Array<number>(sides).fill(0),
    );
    for (let seed = 0; seed < seeds; seed++) {
      const zones = zonesOf(drawZones(rows, sides, seed));
      // The same zones, handed out in another order; the unused ones stay.
      expect([...zones].sort()).toEqual([...drawn].sort());
      expect(zones.slice(sides)).toEqual(drawn.slice(sides));
      for (let side = 0; side < sides; side++) {
        times[side]![drawn.indexOf(zones[side]!)]! += 1;
      }
    }
    // An even share of the seeds, within a third of it.
    const share = seeds / sides;
    for (const row of times) {
      for (const n of row) {
        expect(n).toBeGreaterThan((share * 2) / 3);
        expect(n).toBeLessThan((share * 4) / 3);
      }
    }
  });
});
