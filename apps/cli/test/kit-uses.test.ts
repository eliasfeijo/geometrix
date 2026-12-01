// The kit uses the harness counts (M2 kits spec H-1; arcane duelist F3: the
// Riposte), from a battle's events.

import { describe, expect, test } from "vitest";
import type { BattleEvent, BattleState } from "@geometrix/battle";
import { parseBattleParams } from "@geometrix/battle";
import { readFileSync } from "node:fs";
import { countUses, usesTable, withKits } from "../src/kit-uses.ts";

const triangle = { id: 1, side: 0, dna: "triangle" as const, name: "Ária" };
const square = { id: 2, side: 1, dna: "square" as const, name: "Brasa" };

/** Just what countUses reads of a battle: who is in it, the clock. */
const state = {
  tick: 400,
  params: { start: { countdownMs: 0 }, tick: { ticksPerSecond: 20 } },
  participants: [triangle, square],
} as unknown as BattleState;

describe("the kit uses", () => {
  test("a Riposte of either kind counts as the triangle's riposte (F3)", () => {
    const uses = countUses(state);
    const at = { tick: 9, index: 0 };
    uses.add([
      {
        ...at,
        type: "riposte",
        participant: triangle,
        kind: "melee",
        dir: "left",
      },
      {
        ...at,
        type: "riposte",
        participant: triangle,
        kind: "projectile",
        dir: "up",
      },
      { ...at, type: "guard", participant: triangle, up: true },
      {
        ...at,
        type: "parried",
        participant: triangle,
        from: square,
        threat: 5,
        kind: "melee",
        cell: 3,
      },
    ] as BattleEvent[]);
    const [mine] = uses.result();
    expect(mine).toMatchObject({
      dna: "triangle",
      uses: { riposte: 2, guard: 1 },
    });
    expect(usesTable([uses.result()], 20)).toContain(
      "| triângulo | riposta | 2.00 | 100% de 1 |",
    );
  });
});

describe("the arcane duelist's counters (F5)", () => {
  const at = { tick: 9, index: 0 };

  test("wind-ups, impacts, blocks, parries and steps count for their creep", () => {
    const uses = countUses(state);
    uses.add([
      {
        ...at,
        type: "windup",
        participant: square,
        id: 7,
        dir: "left",
        impactTick: 18,
      },
      { ...at, type: "attacked", participant: square, dir: "left", windup: 7 },
      { ...at, type: "attacked", participant: square, dir: "left" },
      { ...at, type: "blocked", participant: triangle, from: square, cell: 3 },
      {
        ...at,
        type: "perfectParry",
        participant: triangle,
        from: square,
        threat: 7,
        kind: "melee",
        cell: 3,
      },
      { ...at, type: "parryBurned", participant: triangle, threat: 8, cell: 3 },
      {
        ...at,
        type: "shadowStep",
        participant: triangle,
        target: square,
        from: 1,
        cell: 2,
        dir: "left",
      },
      { ...at, type: "chargeEnded", participant: square, reason: "bump" },
    ] as BattleEvent[]);
    const [mine, theirs] = uses.result();
    expect(mine!.uses).toEqual({
      block: 1,
      parry: 1,
      perfect: 1,
      burned: 1,
      shadowStep: 1,
    });
    expect(theirs!.uses).toEqual({ windup: 1, impact: 1, chargeEnded: 1 });
  });

  test("a backstab is the attacker's, whatever its DNA", () => {
    const uses = countUses(state);
    uses.add([
      {
        ...at,
        type: "hit",
        by: square,
        target: triangle,
        damage: 60,
        hp: 10,
        cell: 3,
        backstab: true,
      },
      {
        ...at,
        type: "hit",
        by: triangle,
        target: square,
        damage: 20,
        hp: 10,
        cell: 3,
      },
    ] as BattleEvent[]);
    const [mine, theirs] = uses.result();
    expect(mine!.uses).toEqual({});
    expect(theirs!.uses).toEqual({ backstab: 1 });
  });

  test("the table keeps its old rows when nothing of the duelist happened", () => {
    const uses = countUses(state);
    uses.add([
      { ...at, type: "guard", participant: triangle, up: true },
    ] as BattleEvent[]);
    const table = usesTable([uses.result()], 20);
    expect(table).not.toContain("apara");
    expect(table).not.toContain("passo sombrio");
  });

  test("--kits forces the Parry, the Riposte, the Shadow Step and the backstab", () => {
    const params = parseBattleParams(
      JSON.parse(
        readFileSync(
          new URL("../../../params/battle.json", import.meta.url),
          "utf8",
        ),
      ),
    );
    const on = withKits(params, "on");
    expect([
      on.kits.parry.enabled,
      on.kits.riposte.enabled,
      on.kits.shadowStep.enabled,
      on.backstab.enabled,
    ]).toEqual([1, 1, 1, 1]);
    const off = withKits(on, "off");
    expect([
      off.kits.parry.enabled,
      off.kits.riposte.enabled,
      off.kits.shadowStep.enabled,
      off.backstab.enabled,
    ]).toEqual([0, 0, 0, 0]);
    // Both pass the params' own checks (the Shadow Step needs the dodge).
    expect(() => parseBattleParams(off)).not.toThrow();
    expect(() => parseBattleParams(on)).not.toThrow();
  });
});
