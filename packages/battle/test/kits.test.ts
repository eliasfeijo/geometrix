// The DNA kits (M2 kits spec section 5), on text arenas.

import { describe, expect, test } from "vitest";
import type { BattleEvent } from "../src/events.ts";
import { createBattle } from "../src/setup.ts";
import type { BattleState, Participant } from "../src/state.ts";
import { stepBattle } from "../src/step.ts";
import {
  FIELD,
  humans,
  member,
  paramsWith,
  put,
  run,
  setupOf,
} from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

/** Square (1) facing a circle (2) next to it, both human, the strike on. */
function duel(edit: Edit = () => {}): BattleState {
  const params = paramsWith((p) => {
    p.kits.strike.enabled = 1;
    edit(p);
  });
  const setup = setupOf(FIELD, [[member("square")], [member("circle")]]);
  const state = humans(createBattle(setup, params));
  put(state, 1, 3, 3, "right");
  put(state, 2, 4, 3, "left");
  return state;
}

const square = (state: BattleState): Participant => state.participants[0]!;
const space = (down: boolean) => ({
  type: "intent",
  id: 1,
  move: null,
  attack: down,
});
const press = [space(true), { type: "attackOnce", id: 1 }];

/** Space down for `ticks` ticks, then up for one: the events of the release. */
function hold(state: BattleState, ticks: number): BattleEvent[] {
  const before = run(state, ticks, press);
  expect(before.filter((e) => e.type === "attacked")).toEqual([]);
  return stepBattle(state, [space(false)]);
}

const types = (events: BattleEvent[]) => events.map((e) => e.type);

describe("the hold and the release (B-2, P1)", () => {
  test("a release within the tap window is the basic attack", () => {
    const state = duel();
    expect(types(hold(state, 3))).toContain("attacked");
    expect(state.participants[1]!.hp).toBe(120 - 30);
  });

  test("a press and release within one tick is a tap", () => {
    const state = duel();
    const events = run(state, 1, [...press, space(false)]);
    expect(types(events)).toContain("attacked");
  });

  test("past the window nothing goes out until Space comes up", () => {
    const state = duel();
    run(state, 40, press);
    expect(state.participants[1]!.hp).toBe(120);
    expect(square(state).kit.held).toBe(20);
    expect(types(stepBattle(state, [space(false)]))).toContain("attacked");
    expect(square(state).kit).toMatchObject({ pressed: 0, held: 0 });
  });

  test("the bar does not fill in the attack's cooldown", () => {
    const state = duel();
    hold(state, 1);
    run(state, 10, press);
    expect(square(state).kit).toMatchObject({ pressed: 10, held: 0 });
    // Let go still cooling down: a tap, out when the cooldown ends.
    stepBattle(state, [space(false)]);
    expect(square(state).intent.attackLatch).toBe(true);
    expect(types(run(state, 20))).toContain("attacked");
  });

  test("a change of controller drops the hold without releasing it", () => {
    const state = duel();
    run(state, 10, press);
    run(state, 1, [{ type: "control", id: 1, controller: "gambits" }]);
    expect(square(state).kit).toMatchObject({ pressed: 0, released: null });
  });

  test("with the skill off, a held Space attacks as before (B-1)", () => {
    const state = duel((p) => (p.kits.strike.enabled = 0));
    const events = run(state, 40, press);
    expect(events.filter((e) => e.type === "attacked")).toHaveLength(2);
    expect(square(state).kit.held).toBe(0);
  });

  test("the AI's attack is a tap, so it still attacks", () => {
    const state = duel();
    square(state).gambits = [
      {
        when: { type: "always" },
        then: { type: "attack", target: { by: "nearest" } },
      },
    ];
    square(state).controller = "gambits";
    const events = run(state, 60);
    expect(
      events.filter((e) => e.type === "attacked").length,
    ).toBeGreaterThanOrEqual(2);
  });
});
