// The kit uses the harness counts (M2 kits spec H-1; arcane duelist F3: the
// Riposte), from a battle's events.

import { describe, expect, test } from "vitest";
import type { BattleEvent, BattleState } from "@geometrix/battle";
import { countUses, usesTable } from "../src/kit-uses.ts";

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
