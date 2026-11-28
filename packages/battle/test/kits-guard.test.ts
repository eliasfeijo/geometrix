// The triangle's guard and lance and the circle's fan (M2 kits spec TR, CI,
// SQ-6), on text arenas.

import { describe, expect, test } from "vitest";
import type { BattleEvent } from "../src/events.ts";
import type { Dir } from "../src/arena.ts";
import type { Dna } from "../src/params.ts";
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
  xyOf,
} from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

/** Participant 1 at (2, 3) facing right, 2 at (5, 3) facing left. */
function duel(a: Dna, b: Dna, edit: Edit = () => {}): BattleState {
  const params = paramsWith((p) => {
    p.kits.guard.enabled = 1;
    edit(p);
  });
  const setup = setupOf(FIELD, [[member(a)], [member(b)]]);
  const state = humans(createBattle(setup, params));
  put(state, 1, 2, 3, "right");
  put(state, 2, 5, 3, "left");
  return state;
}

const one = (state: BattleState): Participant => state.participants[0]!;
const intent = (id: number, attack: boolean, move: Dir | null = null) => ({
  type: "intent",
  id,
  move,
  attack,
});
const press = (id: number) => [intent(id, true), { type: "attackOnce", id }];
const of = (events: BattleEvent[], type: BattleEvent["type"]) =>
  events.filter((e) => e.type === type);

describe("the guard (TR-1, TR-3, TR-4)", () => {
  test("rises past the tap window and stands still, turning nothing", () => {
    const state = duel("triangle", "circle");
    run(state, 3, press(1));
    expect(one(state).kit.guard).toBe(false);
    run(state, 1);
    expect(one(state).kit.guard).toBe(true);
    const points = one(state).movePoints;
    const events = run(state, 20, [
      intent(1, true, "up"),
      { type: "face", id: 1, dir: "down" },
    ]);
    expect(xyOf(state, 1)).toEqual([2, 3]);
    expect(one(state)).toMatchObject({ facing: "right", movePoints: points });
    expect(of(events, "attacked")).toEqual([]);
  });

  test("drops at a full bar and rises again after the cooldown", () => {
    const state = duel("triangle", "circle");
    // 2,000 ms of bar are 40 ticks, 1,000 ms of cooldown 20.
    run(state, 39, press(1));
    expect(one(state).kit.guard).toBe(true);
    const events = run(state, 1);
    expect(of(events, "guard")).toMatchObject([{ up: false }]);
    expect(one(state).kit).toMatchObject({
      guard: false,
      held: 0,
      skillCooldownTicks: 20,
    });
    run(state, 19);
    expect(one(state).kit.guard).toBe(false);
    run(state, 1);
    expect(one(state).kit.guard).toBe(true);
  });

  test("released, fires the basic attack and starts the cooldown", () => {
    const state = duel("triangle", "circle");
    run(state, 10, press(1));
    const events = stepBattle(state, [intent(1, false)]);
    expect(of(events, "attacked")).toHaveLength(1);
    expect(one(state).kit).toMatchObject({
      guard: false,
      skillCooldownTicks: 20,
    });
  });

  test("the dodge drops it and starts its cooldown", () => {
    const state = duel("triangle", "circle", (p) => {
      p.kits.dodge.enabled = 1;
    });
    run(state, 10, press(1));
    run(state, 1, [{ type: "dodge", id: 1, dir: "up" }]);
    expect(one(state).kit.guard).toBe(false);
    expect(one(state).kit.skillCooldownTicks).toBeGreaterThan(0);
  });

  test("a change of controller drops it", () => {
    const state = duel("triangle", "circle");
    run(state, 10, press(1));
    run(state, 1, [{ type: "control", id: 1, controller: "gambits" }]);
    expect(one(state).kit.guard).toBe(false);
  });

  test("with the guard off, a held Space attacks as before (B-1)", () => {
    const state = duel("triangle", "circle", (p) => (p.kits.guard.enabled = 0));
    const events = run(state, 20, press(1));
    expect(of(events, "attacked").length).toBeGreaterThan(0);
    expect(one(state).kit.guard).toBe(false);
  });
});

const tap = (id: number) => [...press(id), intent(id, false)];

/** The circle (2) shoots once at the triangle (1), which holds its guard. */
function shootAtGuard(state: BattleState): BattleEvent[] {
  run(state, 4, press(1));
  return run(state, 20, tap(2));
}

describe("blocking (TR-2)", () => {
  test("face to face, the shot stops with no damage", () => {
    const state = duel("triangle", "circle");
    const events = shootAtGuard(state);
    expect(of(events, "blocked")).toHaveLength(1);
    expect(of(events, "hit")).toEqual([]);
    expect(one(state).hp).toBe(one(state).maxHp);
    expect(state.projectiles).toEqual([]);
    expect(state.idleTicks).toBe(state.tick);
  });

  test.each<Dir>(["up", "left"])("facing %s, the shot hits", (facing) => {
    const state = duel("triangle", "circle");
    one(state).facing = facing;
    const events = shootAtGuard(state);
    expect(of(events, "hit")).toHaveLength(1);
  });

  test("a melee blow is not blocked", () => {
    const state = duel("triangle", "square");
    put(state, 2, 3, 3, "left");
    run(state, 4, press(1));
    expect(of(run(state, 1, tap(2)), "hit")).toHaveLength(1);
  });
});

describe("breaking the guard (SQ-6)", () => {
  /** The square (2) holds `ticks`, then strikes the guarding triangle. */
  function strikeGuard(ticks: number) {
    const state = duel("triangle", "square", (p) => {
      p.kits.strike.enabled = 1;
    });
    put(state, 2, 3, 3, "left");
    run(state, 4, press(1));
    run(state, ticks, press(2));
    const events = stepBattle(state, [intent(2, false)]);
    return { state, events };
  }

  test("half the bar drops it, with the damage and the stun", () => {
    // 1,000 ms of bar are 20 ticks.
    const { state, events } = strikeGuard(10);
    expect(of(events, "guardBroken")).toHaveLength(1);
    expect(of(events, "stunned")).toHaveLength(1);
    expect(one(state).kit).toMatchObject({ guard: false, held: 0 });
    expect(one(state).kit.skillCooldownTicks).toBe(20);
    expect(one(state).hp).toBeLessThan(one(state).maxHp);
  });

  test("a weaker strike only hits", () => {
    const { state, events } = strikeGuard(9);
    expect(of(events, "hit")).toHaveLength(1);
    expect(of(events, "guardBroken")).toEqual([]);
    expect(one(state).kit.guard).toBe(true);
  });
});
