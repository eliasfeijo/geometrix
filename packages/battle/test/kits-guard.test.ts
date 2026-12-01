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
  test("with the reflection at 0, the shot stops with no damage", () => {
    const state = duel("triangle", "circle", (p) => {
      p.kits.guard.reflectPermille = 0;
    });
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

  test("with blocksMelee off, a melee blow is not blocked", () => {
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

describe("the reflection (TR-2, TR-5)", () => {
  test("the shot turns, as the triangle's, and hits the shooter", () => {
    const state = duel("triangle", "circle", (p) => {
      p.kits.guard.reflectPermille = 500;
    });
    run(state, 4, press(1));
    const events = run(state, 20, tap(2));
    expect(of(events, "reflected")).toMatchObject([{ dir: "right" }]);
    expect(of(events, "hit")).toMatchObject([
      { by: { id: 1 }, target: { id: 2 }, damage: 12 },
    ]);
  });

  test("it takes the full range again and keeps its speed", () => {
    const state = duel("triangle", "circle");
    run(state, 4, press(1));
    stepBattle(state, tap(2));
    const { cellsPerSecond, range } = state.projectiles[0]!;
    // The shooter steps out of the lane, so the shot flies on.
    put(state, 2, 5, 0);
    while (state.projectiles[0]?.side !== 0) run(state, 1);
    expect(state.projectiles[0]).toMatchObject({
      owner: 1,
      dir: "right",
      cellsPerSecond,
      range,
    });
    const missed = of(run(state, 40), "missed");
    // From (2, 3), six cells to the right.
    expect(missed).toMatchObject([{ by: { id: 1 }, cell: 3 * 9 + 8 }]);
  });

  test("between two guards it turns again", () => {
    const state = duel("triangle", "triangle", (p) => {
      p.kits.lance.enabled = 0;
    });
    run(state, 4, [...press(1), ...press(2)]);
    // A shot of the second triangle's already on its way to the first.
    state.projectiles.push({
      id: state.nextId++,
      owner: 2,
      side: 1,
      cell: 3 * 9 + 4,
      dir: "left",
      points: 0,
      cellsLeft: 3,
      damage: 20,
      cellsPerSecond: 10,
      range: 4,
      fan: false,
      riposted: false,
    });
    const events = run(state, 20);
    expect(of(events, "reflected").slice(0, 2)).toMatchObject([
      { participant: { id: 1 } },
      { participant: { id: 2 } },
    ]);
    expect(of(events, "hit")).toEqual([]);
  });
});

describe("the lance (TR-6)", () => {
  const lance: Edit = (p) => {
    p.kits.guard.enabled = 0;
    p.kits.lance.enabled = 1;
  };
  const jab = (state: BattleState) => run(state, 1, tap(1));

  test("hits at once up to its reach, with no projectile", () => {
    const state = duel("triangle", "circle", lance);
    put(state, 2, 4, 3);
    expect(of(jab(state), "hit")).toMatchObject([{ target: { id: 2 } }]);
    expect(state.projectiles).toEqual([]);
    const far = duel("triangle", "circle", lance);
    expect(of(jab(far), "hit")).toEqual([]);
    expect(far.projectiles).toEqual([]);
  });

  test("passes an ally", () => {
    const params = paramsWith(lance);
    const setup = setupOf(FIELD, [
      [member("triangle"), member("square")],
      [member("circle")],
    ]);
    const state = humans(createBattle(setup, params));
    put(state, 1, 2, 3, "right");
    put(state, 2, 3, 3);
    put(state, 3, 4, 3);
    expect(of(jab(state), "hit")).toMatchObject([{ target: { id: 3 } }]);
  });

  test("is stopped by rock", () => {
    const rows = [...FIELD];
    rows[3] = ".1.#...2.";
    const setup = setupOf(rows, [[member("triangle")], [member("circle")]]);
    const state = humans(createBattle(setup, paramsWith(lance)));
    put(state, 1, 2, 3, "right");
    put(state, 2, 4, 3);
    expect(of(jab(state), "hit")).toEqual([]);
  });

  test("off, the triangle shoots", () => {
    const state = duel("triangle", "circle", (p) => (p.kits.guard.enabled = 0));
    jab(state);
    expect(state.projectiles).toHaveLength(1);
  });
});

describe("the fan (CI-1..CI-3)", () => {
  /** The circle (1) holds `ticks` and lets go. */
  function fan(ticks: number, edit: Edit = () => {}, x = 2, y = 3) {
    const state = duel("circle", "triangle", (p) => {
      p.kits.guard.enabled = 0;
      p.kits.fan.enabled = 1;
      edit(p);
    });
    put(state, 1, x, y, "right");
    put(state, 2, 7, 5);
    run(state, ticks, press(1));
    const events = stepBattle(state, [intent(1, false)]);
    return { state, events };
  }
  const lanes = (state: BattleState) =>
    state.projectiles.map((p) => Math.floor(p.cell / 9)).sort();

  test("three lanes, with its cooldown and the basic one's", () => {
    const { state, events } = fan(10);
    expect(of(events, "fan")).toHaveLength(1);
    expect(lanes(state)).toEqual([2, 3, 4]);
    expect(state.projectiles.every((p) => p.fan)).toBe(true);
    expect(one(state).kit.skillCooldownTicks).toBe(120);
    expect(one(state).cooldownTicks).toBeGreaterThan(0);
  });

  test("the range grows with the bar, 3 to 8 cells", () => {
    expect(fan(4).state.projectiles[0]!.range).toBe(4);
    expect(fan(40).state.projectiles[0]!.range).toBe(8);
  });

  test("no shot starts off the grid or on rock", () => {
    expect(lanes(fan(10, () => {}, 2, 0).state)).toEqual([0, 1]);
    expect(fan(10, () => {}, 8, 3).state.projectiles).toEqual([]);
  });

  test("walking fills the bar", () => {
    const walker = duel("circle", "triangle", (p) => {
      p.kits.fan.enabled = 1;
    });
    run(walker, 10, [intent(1, true, "up")]);
    expect(one(walker).kit.held).toBe(10);
    expect(xyOf(walker, 1)[1]).toBeLessThan(3);
  });

  test("goes out in the attack's cooldown", () => {
    const { state } = fan(0);
    run(state, 8, press(1));
    one(state).cooldownTicks = 10;
    expect(of(stepBattle(state, [intent(1, false)]), "fan")).toHaveLength(1);
  });

  test("while it cools down, a release is the basic shot (CI-3)", () => {
    const { state } = fan(10);
    run(state, 60);
    run(state, 10, press(1));
    const events = stepBattle(state, [intent(1, false)]);
    expect(of(events, "attacked")).toHaveLength(1);
    expect(of(events, "fan")).toEqual([]);
  });

  test("a guard only blocks it, with the reflection on (TR-2)", () => {
    const state = duel("triangle", "circle", (p) => {
      p.kits.fan.enabled = 1;
    });
    run(state, 4, press(1));
    run(state, 10, press(2));
    const events = run(state, 20, [intent(2, false)]);
    expect(of(events, "blocked")).toHaveLength(1);
    expect(of(events, "reflected")).toEqual([]);
  });
});
