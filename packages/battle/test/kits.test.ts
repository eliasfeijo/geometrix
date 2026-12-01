// The DNA kits (M2 kits spec section 5), on text arenas.

import { describe, expect, test } from "vitest";
import type { BattleEvent } from "../src/events.ts";
import { validateCommand } from "../src/commands.ts";
import { createBattle } from "../src/setup.ts";
import { battleView } from "../src/view.ts";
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

describe("the charged strike (SQ-1, SQ-2) and the stun (B-4)", () => {
  const circle = (state: BattleState) => state.participants[1]!;

  test("a tap deals the DNA's damage and the short stun", () => {
    const state = duel();
    hold(state, 1);
    expect(circle(state).hp).toBe(90);
    expect(circle(state).kit.stunTicks).toBe(2);
  });

  test("damage and stun grow with the bar, up to a full one", () => {
    const half = duel();
    hold(half, 10);
    expect(circle(half).hp).toBe(120 - 45);
    expect(circle(half).kit.stunTicks).toBe(7);

    const full = duel();
    hold(full, 50);
    expect(circle(full).hp).toBe(120 - 60);
    expect(circle(full).kit.stunTicks).toBe(12);
  });

  test("a strike into an empty cell misses and cools the attack", () => {
    const state = duel();
    put(state, 2, 6, 3);
    hold(state, 20);
    expect(circle(state).hp).toBe(120);
    expect(square(state).cooldownTicks).toBe(20);
  });

  test("the stun stops the walk for its ticks, and nothing piles up", () => {
    const state = duel();
    hold(state, 20);
    const walk = { type: "intent", id: 2, move: "down", attack: false };
    const from = circle(state).cell;
    const points = circle(state).movePoints;
    run(state, 12, [walk]);
    expect(circle(state).cell).toBe(from);
    expect(circle(state).movePoints).toBe(points);
    expect(circle(state).facing).toBe("down");
    run(state, 4);
    expect(circle(state).cell).not.toBe(from);
  });

  test("the stunned creep still attacks", () => {
    const state = duel();
    hold(state, 20);
    const events = run(state, 1, [{ type: "attackOnce", id: 2 }]);
    expect(types(events)).toContain("attacked");
  });

  test("a new stun keeps the longer time, never the sum", () => {
    const state = duel();
    run(state, 20, press);
    circle(state).kit.stunTicks = 30;
    stepBattle(state, [space(false)]);
    // One tick of the old one went in this step's walk, before the blow.
    expect(circle(state).kit.stunTicks).toBe(29);
  });

  test("with the strike off, a hit does not stun", () => {
    const state = duel((p) => (p.kits.strike.enabled = 0));
    run(state, 1, press);
    expect(circle(state).hp).toBe(90);
    expect(circle(state).kit.stunTicks).toBe(0);
  });
});

describe("the events (D18)", () => {
  test("a charged strike says its charge and the stun it left", () => {
    const events = hold(duel(), 10);
    expect(types(events)).toEqual(["attacked", "strike", "hit", "stunned"]);
    expect(events[1]).toMatchObject({ chargePermille: 500 });
    expect(events[3]).toMatchObject({ ticks: 7 });
  });

  test("a tap emits no strike, only the stun", () => {
    expect(types(hold(duel(), 1))).toEqual(["attacked", "hit", "stunned"]);
  });
});

describe("the countdown (B-3)", () => {
  const counting = () => duel((p) => (p.start.countdownMs = 1000));

  test("no bar fills, and a Space held to its end starts the hold", () => {
    const state = counting();
    run(state, 20, press);
    expect(square(state).kit).toMatchObject({ pressed: 0, held: 0 });
    run(state, 5);
    expect(square(state).kit).toMatchObject({ pressed: 5, held: 5 });
    expect(types(stepBattle(state, [space(false)]))).toContain("strike");
  });

  test("a tap let go during it is gone", () => {
    const state = counting();
    run(state, 5, press);
    run(state, 1, [space(false)]);
    const events = run(state, 40);
    expect(types(events)).not.toContain("attacked");
  });
});

describe("the charge (SQ-3, SQ-5)", () => {
  /** The square alone on its row, walking right with Space held. */
  function charging(edit: Edit = () => {}): BattleState {
    const state = duel(edit);
    put(state, 1, 0, 3, "right");
    put(state, 2, 8, 0, "left");
    return state;
  }
  const walk = (attack: boolean) => ({
    type: "intent",
    id: 1,
    move: "right",
    attack,
  });

  test("a held bar speeds the walk up, on top of the load", () => {
    const cells = (attack: boolean, materia: number) => {
      const state = charging();
      square(state).carry.materia = materia;
      run(state, 30, [walk(attack)]);
      return square(state).cell;
    };
    expect(cells(true, 0)).toBeGreaterThan(cells(false, 0));
    expect(cells(true, 30)).toBeGreaterThan(cells(false, 30));
    expect(cells(true, 30)).toBeLessThan(cells(true, 0));
  });

  test("the charge starts once and lasts at most its ticks", () => {
    const state = charging((p) => {
      p.kits.strike.chargeMaxMs = 500;
    });
    const events = run(state, 15, [walk(true)]);
    expect(events.filter((e) => e.type === "charge")).toHaveLength(1);
    expect(square(state).kit).toMatchObject({ charged: 10, held: 15 });
    expect(battleView(state).participants[0]!.kit.charging).toBe(false);
  });

  test("standing does not charge; the cooldown holds it back", () => {
    const state = charging();
    run(state, 10, [space(true)]);
    expect(square(state).kit.charged).toBe(0);
    stepBattle(state, [space(false)]);
    run(state, 5, [walk(true)]);
    expect(square(state).kit).toMatchObject({ held: 0, charged: 0 });
    // The attack's cooldown over, bar and charge come back (SQ-5).
    run(state, 20);
    expect(square(state).kit.charged).toBeGreaterThan(0);
  });
});

describe("the charge's collision (SQ-4, P8)", () => {
  /** The square two cells from the circle, charging at it. */
  function collide(): { state: BattleState; events: BattleEvent[] } {
    const state = duel();
    put(state, 1, 2, 3, "right");
    const walk = { type: "intent", id: 1, move: "right", attack: true };
    const events: BattleEvent[] = [];
    while (!types(events).includes("collision")) {
      events.push(...stepBattle(state, [walk]));
      expect(state.tick).toBeLessThan(40);
    }
    return { state, events };
  }

  test("strikes in the step's own tick, with the bar as charge", () => {
    const { state, events } = collide();
    const last = events.filter((e) => e.tick === state.tick - 1);
    expect(types(last)).toEqual(
      expect.arrayContaining(["collision", "strike", "hit", "stunned"]),
    );
    expect(state.participants[1]!.hp).toBeLessThan(120 - 30);
    expect(square(state).cell % state.arena.width).toBe(3);
    expect(square(state).kit).toMatchObject({ held: 0, charged: 0 });
    expect(square(state).cooldownTicks).toBeGreaterThan(0);
  });

  test("a release in the cooldown does nothing", () => {
    const { state } = collide();
    run(state, 3);
    const events = run(state, 40, [space(false)]);
    expect(types(events)).not.toContain("attacked");
  });

  test("held on, the bar comes back with the attack's cooldown", () => {
    const { state } = collide();
    run(state, 30, [space(true)]);
    expect(square(state).kit.held).toBeGreaterThan(3);
    expect(types(stepBattle(state, [space(false)]))).toContain("strike");
  });

  test("walking into an enemy without Space does not strike", () => {
    const state = duel();
    const events = run(state, 20, [
      { type: "intent", id: 1, move: "right", attack: false },
    ]);
    expect(types(events)).not.toContain("attacked");
  });
});

describe("the dodge's dash (DG-1, P5)", () => {
  const dodge = (id: number, dir: string) => ({ type: "dodge", id, dir });
  /** The duel with the dodge on, the creeps far apart. */
  function ready(edit: Edit = () => {}): BattleState {
    const state = duel((p) => {
      p.kits.dodge.enabled = 1;
      edit(p);
    });
    put(state, 1, 3, 3, "right");
    put(state, 2, 6, 3, "left");
    return state;
  }

  test("one cell per tick, without turning, then over", () => {
    const state = ready();
    const events = run(state, 1, [dodge(1, "up")]);
    expect(types(events)).toContain("dodge");
    expect(xyOf(state, 1)).toEqual([3, 2]);
    run(state, 1);
    expect(xyOf(state, 1)).toEqual([3, 1]);
    run(state, 5);
    expect(xyOf(state, 1)).toEqual([3, 1]);
    expect(square(state).facing).toBe("right");
    expect(square(state).kit.dash).toBeNull();
  });

  test("stops before a creep and before the grid's end", () => {
    const state = ready();
    put(state, 2, 5, 3);
    run(state, 3, [dodge(1, "right")]);
    expect(xyOf(state, 1)).toEqual([4, 3]);
    const edge = ready();
    put(edge, 1, 3, 0);
    run(edge, 3, [dodge(1, "up")]);
    expect(xyOf(edge, 1)).toEqual([3, 0]);
    expect(square(edge).kit.dash).toBeNull();
  });

  test("two dashes for one cell: the lower id takes it", () => {
    const state = ready();
    put(state, 2, 5, 3);
    run(state, 1, [dodge(2, "left"), dodge(1, "right")]);
    expect(xyOf(state, 1)).toEqual([4, 3]);
    expect(xyOf(state, 2)).toEqual([5, 3]);
  });

  test("refused when off, cooling down, stunned or in the countdown", () => {
    const refusal = (state: BattleState) =>
      validateCommand(state, dodge(1, "up"));
    expect(refusal(duel())).toBe("the dodge is off");
    const state = ready();
    expect(refusal(state)).toBeNull();
    square(state).kit.stunTicks = 2;
    expect(refusal(state)).toBe("stunned");
    square(state).kit.stunTicks = 0;
    run(state, 1, [dodge(1, "up")]);
    expect(refusal(state)).toBe("the dodge is cooling down");
    const waiting = ready((p) => {
      p.start.countdownMs = 1000;
    });
    expect(refusal(waiting)).toBe("no dodge in the countdown");
  });
});

describe("untouchable on the dash (DG-2, DG-4, P4)", () => {
  const dodge = { type: "dodge", id: 2, dir: "up" };
  const dodging = () => duel((p) => (p.kits.dodge.enabled = 1));

  test("a blow on the dash's tick is lost", () => {
    const state = dodging();
    const events = run(state, 1, [
      dodge,
      { type: "attackOnce", id: 1 },
      space(false),
    ]);
    expect(types(events)).toContain("attacked");
    expect(types(events)).not.toContain("hit");
  });

  test("a shot passes through, and hits again after the dash", () => {
    const state = dodging();
    const shot = (x: number) => ({
      id: 99,
      owner: 1,
      side: 0,
      cell: 3 * state.arena.width + x,
      dir: "right" as const,
      points: 0,
      cellsLeft: 3,
      damage: 10,
      cellsPerSecond: 10,
      range: 6,
      fan: false,
      riposted: false,
    });
    // The shot waits on the cell the dash goes through.
    put(state, 2, 5, 3);
    state.projectiles.push(shot(6));
    const dash = { type: "dodge", id: 2, dir: "right" };
    const events = run(state, 1, [dash]);
    expect(xyOf(state, 2)).toEqual([6, 3]);
    expect(types(events)).not.toContain("hit");
    expect(state.projectiles).toHaveLength(1);
    run(state, 1);
    state.projectiles = [shot(7)];
    expect(types(run(state, 1))).toContain("hit");
  });

  test("a dash onto an exit cell counts towards the escape", () => {
    const state = dodging();
    put(state, 2, 4, 2);
    run(state, 2, [dodge]);
    expect(xyOf(state, 2)).toEqual([4, 0]);
    expect(state.participants[1]!.exitTicks).toBeGreaterThan(0);
  });
});

describe("the dodge's priority and its load (DG-3, DG-5, B-3)", () => {
  const dodge = { type: "dodge", id: 1, dir: "up" };
  const on = (edit: Edit = () => {}) =>
    duel((p) => {
      p.kits.dodge.enabled = 1;
      edit(p);
    });

  test("it resets the bar and the charge; a held Space starts over", () => {
    const state = on();
    put(state, 1, 0, 3, "right");
    put(state, 2, 8, 0);
    const walk = { type: "intent", id: 1, move: "right", attack: true };
    run(state, 10, [walk]);
    expect(square(state).kit.charged).toBe(10);
    run(state, 1, [dodge]);
    expect(square(state).kit).toMatchObject({ held: 1, charged: 0 });
    run(state, 4);
    expect(square(state).kit.held).toBe(5);
    expect(square(state).kit.charged).toBeGreaterThan(0);
  });

  test("the load stretches the cooldown, not the distance", () => {
    const cooldown = (materia: number) => {
      const state = on();
      put(state, 1, 3, 3);
      square(state).carry.materia = materia;
      run(state, 2, [dodge]);
      expect(xyOf(state, 1)).toEqual([3, 1]);
      return square(state).kit.dodgeCooldownTicks;
    };
    const base = cooldown(0) + 2;
    expect(cooldown(15) + 2).toBe(Math.floor((base * 1500) / 1000));
    expect(cooldown(30) + 2).toBe(base * 2);
  });

  test("a dodge sent during the countdown is dropped", () => {
    const state = on((p) => {
      p.start.countdownMs = 200;
    });
    const events = run(state, 10, [dodge]);
    expect(types(events)).not.toContain("dodge");
    expect(xyOf(state, 1)).toEqual([3, 3]);
  });
});
