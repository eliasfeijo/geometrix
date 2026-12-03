// A closed arena (M2 combat mode spec D18, plan section 3): rock on the whole
// outer ring, so there is no exit to flee to or to escape by.

import { describe, expect, test } from "vitest";
import {
  actionCommands,
  battleView,
  createBattle,
  createMind,
  defaultGambits,
  isExit,
  stepBattle,
  type BattleEvent,
} from "@geometrix/battle";
import { loadTestParams, member, put, setupOf } from "./helpers.ts";

const CLOSED = [
  "###########",
  "#.........#",
  "#.1.....2.#",
  "#.1.....2.#",
  "#.1.....2.#",
  "#.........#",
  "###########",
];

describe("flee in a closed arena", () => {
  test("cannot be done, so the next rule acts", () => {
    const state = createBattle(
      setupOf(CLOSED, [
        [
          member("circle", {
            hp: 10,
            gambits: defaultGambits("circle"),
            reaction: "hard",
          }),
        ],
        [member("square")],
      ]),
      loadTestParams(),
    );
    state.participants[1]!.controller = "human";
    const self = put(state, 1, 2, 3, "right");
    put(state, 2, 8, 3, "left");
    // Low on HP, the marksman's first rule is flee: it has no cell to go to.
    expect(defaultGambits("circle")[0]!.then).toEqual({ type: "flee" });
    const mind = createMind(state, battleView(state), self);
    expect(actionCommands(mind, { type: "flee" }, { type: "always" })).toBe(
      null,
    );
    // The rules below it still run: it hurts the square.
    const events: BattleEvent[] = [];
    for (let i = 0; i < 200 && state.ended === null; i++) {
      events.push(...stepBattle(state, []));
    }
    expect(events.some((e) => e.type === "hit" && e.by?.id === 1)).toBe(true);
  });

  test.each(Array.from({ length: 20 }, (_, i) => i + 1))(
    "nobody ever escapes by the edge (seed %i)",
    (seed) => {
      const wounded = (dna: "circle" | "triangle") =>
        member(dna, {
          hp: 20,
          gambits: defaultGambits(dna),
          reaction: "hard",
        });
      const state = createBattle(
        setupOf(
          CLOSED,
          [
            [wounded("circle"), wounded("triangle")],
            [wounded("circle"), wounded("triangle")],
          ],
          seed,
        ),
        loadTestParams(),
      );
      const maxTicks = 600 * state.params.tick.ticksPerSecond;
      while (state.ended === null && state.tick < maxTicks) {
        for (const event of stepBattle(state, [])) {
          if (event.type === "escaped") expect(event.reason).toBe("idle");
        }
        for (const p of state.participants) {
          expect(isExit(state.arena, p.cell)).toBe(false);
        }
      }
      expect(state.ended).not.toBeNull();
    },
  );
});
