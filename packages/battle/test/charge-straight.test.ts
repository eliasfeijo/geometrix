// The square's straight charge (arcane duelist spec R25, section 5.11), on
// text arenas.

import { describe, expect, test } from "vitest";
import { validateCommand } from "../src/commands.ts";
import type { BattleEvent } from "../src/events.ts";
import { createBattle } from "../src/setup.ts";
import type { BattleState, Participant } from "../src/state.ts";
import { stepBattle } from "../src/step.ts";
import { battleView } from "../src/view.ts";
import { humans, member, paramsWith, put, run, setupOf } from "./helpers.ts";

/** A wide arena (7 × 25), the fight along row 3, stretches at the ends. */
const ROW = 3;
const WIDE = [
  ".".repeat(25),
  ".".repeat(25),
  ".1" + ".".repeat(21) + "2.",
  ".1" + ".".repeat(21) + "2.",
  ".1" + ".".repeat(21) + "2.",
  ".".repeat(25),
  ".".repeat(25),
];

function straight(rows: string[] = WIDE): BattleState {
  const params = paramsWith((p) => {
    p.kits.strike.enabled = 1;
    p.kits.strike.straight = 1;
  });
  const setup = setupOf(rows, [[member("square")], [member("circle")]]);
  const state = humans(createBattle(setup, params));
  put(state, 2, rows[0]!.length - 3, 1, "left");
  return state;
}

const square = (state: BattleState): Participant => state.participants[0]!;
const column = (state: BattleState) => square(state).cell % state.arena.width;
const walk = (move: string | null, attack: boolean) => ({
  type: "intent",
  id: 1,
  move,
  attack,
});
const ends = (events: BattleEvent[]) =>
  events.flatMap((e) => (e.type === "chargeEnded" ? [e.reason] : []));
const types = (events: BattleEvent[]) => events.map((e) => e.type);

/** The square at the left of the row, running right past the tap window. */
function running(): BattleState {
  const state = straight();
  put(state, 1, 0, ROW, "right");
  run(state, 5, [walk("right", true)]);
  expect(square(state).kit.chargeDir).toBe("right");
  return state;
}

describe("the straight charge's course (B-58, B-58a)", () => {
  test("it locks after the tap window and says so once", () => {
    const state = straight();
    put(state, 1, 0, ROW, "right");
    const first = run(state, 3, [walk("right", true)]);
    expect(square(state).kit.chargeDir).toBeNull();
    expect(types(first)).not.toContain("charge");
    const events = run(state, 5, [walk("right", true)]);
    expect(types(events).filter((t) => t === "charge")).toHaveLength(1);
    expect(battleView(state).participants[0]!.kit).toMatchObject({
      chargeDir: "right",
      charging: true,
    });
  });

  test("another direction neither turns nor stops it, nor does face", () => {
    const state = running();
    const row = Math.floor(square(state).cell / state.arena.width);
    const before = column(state);
    run(state, 6, [walk("up", true)]);
    expect(square(state).facing).toBe("right");
    expect(Math.floor(square(state).cell / state.arena.width)).toBe(row);
    expect(column(state)).toBeGreaterThan(before);
    expect(validateCommand(state, { type: "face", id: 1, dir: "up" })).toBe(
      "charging",
    );
  });

  test("a release within the tap window is still a tap", () => {
    const state = straight();
    put(state, 1, 0, ROW, "right");
    run(state, 2, [walk("right", true)]);
    const events = stepBattle(state, [walk("right", false)]);
    expect(types(events)).toContain("attacked");
    expect(ends(events)).toEqual([]);
  });
});

describe("the speed (B-58b)", () => {
  test("it speeds up past the circle and never runs out", () => {
    const state = straight();
    put(state, 1, 0, ROW, "right");
    put(state, 2, 22, 1, "left");
    // 3 cells/s walking, 6 at the top: 10 cells in about 2 s of running.
    const events = run(state, 40, [walk("right", true)]);
    expect(column(state)).toBeGreaterThanOrEqual(10);
    expect(types(events).filter((t) => t === "charge")).toHaveLength(1);
    expect(ends(events)).toEqual([]);
  });

  test("at the top it covers 6 cells a second", () => {
    const state = straight();
    put(state, 1, 0, ROW, "right");
    put(state, 2, 22, 1, "left");
    run(state, 24, [walk("right", true)]);
    const from = column(state);
    run(state, 20, [walk("right", true)]);
    // It has to stop at the edge: 6 cells fit before column 24.
    expect(column(state) - from).toBe(6);
  });
});

describe("how it ends (B-58d)", () => {
  /** Ended with no blow, the cooldown running and the bar spent. */
  function spent(state: BattleState, events: BattleEvent[]) {
    expect(types(events)).not.toContain("attacked");
    expect(square(state).kit).toMatchObject({
      chargeDir: null,
      held: 0,
      charged: 0,
    });
    expect(square(state).cooldownTicks).toBeGreaterThan(0);
  }

  test("Space released: no blow, the attack's cooldown", () => {
    const state = running();
    const events = stepBattle(state, [walk("right", false)]);
    expect(ends(events)).toEqual(["release"]);
    spent(state, events);
    expect(square(state).cooldownTicks).toBe(20);
    expect(types(run(state, 25, [walk(null, false)]))).not.toContain(
      "attacked",
    );
  });

  test("the direction released ends it too, Space still held", () => {
    const state = running();
    const events = stepBattle(state, [walk(null, true)]);
    expect(ends(events)).toEqual(["release"]);
    spent(state, events);
  });

  test("bumping into the edge, rock or an ally ends it", () => {
    for (const blocker of ["edge", "rock", "ally"] as const) {
      const rows = [...WIDE];
      if (blocker === "rock")
        rows[ROW] = rows[ROW]!.replace(/^(.{12})\./, "$1#");
      const params = paramsWith((p) => {
        p.kits.strike.enabled = 1;
        p.kits.strike.straight = 1;
      });
      const setup = setupOf(rows, [
        [member("square"), member("triangle")],
        [member("circle")],
      ]);
      const state = humans(createBattle(setup, params));
      put(state, 1, 0, ROW, "right");
      put(
        state,
        2,
        blocker === "ally" ? 12 : 0,
        blocker === "ally" ? ROW : 5,
        "up",
      );
      put(state, 3, 22, 1, "left");
      const events = run(state, 110, [walk("right", true)]);
      // Held on, it charges again after the cooldown, and bumps again.
      expect(ends(events)[0], blocker).toBe("bump");
      expect(types(events), blocker).not.toContain("attacked");
    }
  });

  test("held on after a bump, a new charge starts after the cooldown", () => {
    const state = straight();
    put(state, 1, 22, ROW, "right");
    const first = run(state, 25, [walk("right", true)]);
    expect(ends(first)).toEqual(["bump"]);
    put(state, 1, 0, ROW, "right");
    const later = run(state, 20, [walk("right", true)]);
    expect(types(later)).toContain("charge");
  });

  test("a stun ends it", () => {
    const state = running();
    square(state).kit.stunTicks = 3;
    const events = stepBattle(state, [walk("right", true)]);
    expect(ends(events)).toEqual(["stun"]);
    spent(state, events);
  });

  test("a root ends it", () => {
    const state = running();
    square(state).kit.rootTicks = 3;
    expect(ends(stepBattle(state, [walk("right", true)]))).toEqual(["root"]);
  });

  test("a dodge cancels it with no attack cooldown", () => {
    const params = paramsWith((p) => {
      p.kits.strike.enabled = 1;
      p.kits.strike.straight = 1;
      p.kits.dodge.enabled = 1;
    });
    const setup = setupOf(WIDE, [[member("square")], [member("circle")]]);
    const state = humans(createBattle(setup, params));
    put(state, 1, 0, ROW, "right");
    put(state, 2, 22, 1, "left");
    run(state, 5, [walk("right", true)]);
    const events = stepBattle(state, [{ type: "dodge", id: 1, dir: "up" }]);
    expect(ends(events)).toEqual([]);
    expect(square(state).cooldownTicks).toBe(0);
  });
});

describe("the collision (B-58c)", () => {
  test("an enemy in the way is struck, at any moment of the run", () => {
    const state = straight();
    put(state, 1, 0, ROW, "right");
    put(state, 2, 14, ROW, "left");
    const events = run(state, 60, [walk("right", true)]);
    expect(types(events)).toContain("collision");
    expect(types(events)).toContain("hit");
    expect(ends(events)).toEqual([]);
  });

  test("holding Space standing still, then releasing, still strikes", () => {
    const state = straight();
    put(state, 1, 3, ROW, "right");
    put(state, 2, 4, ROW, "left");
    run(state, 20, [walk(null, true)]);
    const events = stepBattle(state, [walk(null, false)]);
    expect(types(events)).toContain("strike");
    expect(types(events)).toContain("hit");
  });
});

test("the same log gives the same state mid-charge", () => {
  const first = running();
  const again = structuredClone(first);
  for (let i = 0; i < 30; i++) {
    stepBattle(first, [walk("right", true)]);
    stepBattle(again, [walk("right", true)]);
  }
  expect(again).toEqual(first);
});
