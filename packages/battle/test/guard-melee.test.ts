// The guard against frontal melee (arcane duelist spec section 5.3a, B-17d,
// B-17e; K1's change 2), on text arenas: a raised guard facing a melee blow
// blocks it unless the blow breaks it.

import { describe, expect, test } from "vitest";
import type { Dir } from "../src/arena.ts";
import type { BattleEvent } from "../src/events.ts";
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
} from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

/**
 * The guarding triangle (1) at (4, 3) facing left, the attacker (2) at (3, 3)
 * facing it; the guard and its melee block on.
 */
function duel(attacker: Dna, edit: Edit = () => {}): BattleState {
  const params = paramsWith((p) => {
    p.kits.guard.enabled = 1;
    p.kits.guard.blocksMelee = 1;
    edit(p);
  });
  const setup = setupOf(FIELD, [[member("triangle")], [member(attacker)]]);
  const state = humans(createBattle(setup, params));
  put(state, 1, 4, 3, "left");
  put(state, 2, 3, 3, "right");
  return state;
}

const guard = (state: BattleState): Participant => state.participants[0]!;
const intent = (id: number, attack: boolean, move: Dir | null = null) => ({
  type: "intent",
  id,
  move,
  attack,
});
const press = (id: number) => [intent(id, true), { type: "attackOnce", id }];
const tap = (id: number) => [...press(id), intent(id, false)];
const of = (events: BattleEvent[], type: BattleEvent["type"]) =>
  events.filter((e) => e.type === type);

/** The triangle raises its guard: up after 4 ticks held (tapMs 150). */
function raise(state: BattleState): void {
  run(state, 4, press(1));
  expect(guard(state).kit.guard).toBe(true);
}

/** Nothing reached the triangle: no hit, no stun, the idle clock running. */
function expectBlocked(state: BattleState, events: BattleEvent[]): void {
  expect(of(events, "blocked")).toMatchObject([
    { participant: { id: 1 }, from: { id: 2 }, cell: guard(state).cell },
  ]);
  expect(of(events, "hit")).toEqual([]);
  expect(of(events, "stunned")).toEqual([]);
  expect(guard(state).hp).toBe(guard(state).maxHp);
  expect(guard(state).kit).toMatchObject({ guard: true, stunTicks: 0 });
  expect(state.idleTicks).toBe(state.tick);
}

const strikeOn: Edit = (p) => (p.kits.strike.enabled = 1);

describe("a frontal blow on a raised guard (B-17d)", () => {
  test("the square's tap strike is blocked", () => {
    const state = duel("square", strikeOn);
    raise(state);
    expectBlocked(state, run(state, 1, tap(2)));
  });

  test("a plain instant blow is blocked", () => {
    const state = duel("square");
    raise(state);
    expectBlocked(state, run(state, 1, tap(2)));
  });

  test("a wound-up blow is blocked at its impact", () => {
    const state = duel("square", (p) => (p.dna.square.windupMs = 450));
    raise(state);
    const events = run(state, 10, tap(2));
    expect(of(events, "blocked")[0]!.tick).toBe(4 + 9);
    expectBlocked(state, events);
  });

  test("a reach-2 melee blow is blocked", () => {
    const state = duel("triangle", (p) => {
      p.dna.triangle.projectileCellsPerSecond = 0;
      p.dna.triangle.range = 2;
    });
    put(state, 2, 2, 3, "right");
    raise(state);
    expectBlocked(state, run(state, 1, tap(2)));
  });

  test("with blocksMelee off, the blow lands as before", () => {
    const state = duel("square", (p) => (p.kits.guard.blocksMelee = 0));
    raise(state);
    const events = run(state, 1, tap(2));
    expect(of(events, "blocked")).toEqual([]);
    expect(of(events, "hit")).toHaveLength(1);
  });

  test.each<[string, Dir]>([
    ["side", "up"],
    ["rear", "right"],
  ])("a %s blow lands", (_, facing) => {
    const state = duel("square");
    guard(state).facing = facing;
    raise(state);
    const events = run(state, 1, tap(2));
    expect(of(events, "blocked")).toEqual([]);
    expect(of(events, "hit")).toMatchObject([{ target: { id: 1 } }]);
  });
});

describe("a strike that breaks the guard (B-17e)", () => {
  /** The square holds `ticks` standing, then releases: a charged strike. */
  function release(ticks: number) {
    const state = duel("square", strikeOn);
    raise(state);
    run(state, ticks, [intent(2, true)]);
    const events = stepBattle(state, [intent(2, false)]);
    return { state, events };
  }

  test("exactly at the threshold, it lands whole and drops the guard", () => {
    // breakGuardPermille 500 of a 20-tick bar: 10 ticks held.
    const { state, events } = release(10);
    expect(of(events, "blocked")).toEqual([]);
    expect(of(events, "hit")).toHaveLength(1);
    expect(of(events, "stunned")).toHaveLength(1);
    expect(of(events, "guardBroken")).toHaveLength(1);
    expect(guard(state).kit.guard).toBe(false);
  });

  test("one tick short, it is blocked", () => {
    const { state, events } = release(9);
    expectBlocked(state, events);
  });
});

describe("the charge's collision on a guard (B-17d, B-17e)", () => {
  /**
   * The square holds Space `ticks` standing (its bar), then steps into the
   * guarding triangle on the next tick: the collision strike.
   */
  function collide(ticks: number) {
    const state = duel("square", strikeOn);
    raise(state);
    run(state, ticks, [intent(2, true)]);
    const events = stepBattle(state, [intent(2, true, "right")]);
    expect(of(events, "collision")).toHaveLength(1);
    return { state, events };
  }

  test("below the threshold it is blocked, and the strike is spent", () => {
    const { state, events } = collide(0);
    expectBlocked(state, events);
    const square = state.participants[1]!;
    expect(square.kit).toMatchObject({ held: 0, charged: 0, spent: true });
    expect(square.cooldownTicks).toBeGreaterThan(0);
  });

  test("at the threshold it breaks the guard and lands", () => {
    const { state, events } = collide(9);
    expect(of(events, "hit")).toHaveLength(1);
    expect(of(events, "guardBroken")).toHaveLength(1);
    expect(guard(state).kit.guard).toBe(false);
  });
});
