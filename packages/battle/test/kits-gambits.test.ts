// The gambits with the kits (M2 kits spec D15, G-1..G-4), on text arenas.

import { describe, expect, test } from "vitest";
import {
  actionCommands,
  battleView,
  copyGambits,
  createBattle,
  createMind,
  meleeReach,
  type Action,
  type BattleParams,
  type BattleState,
  type Dir,
  type Dna,
  type BattleEvent,
} from "@geometrix/battle";
import { FIELD, member, paramsWith, put, run, setupOf } from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

/** Participant 1 at (2, 3) facing right, 2 at (5, 3) facing left. */
function duel(a: Dna, b: Dna, edit: Edit): BattleState {
  const params: BattleParams = paramsWith(edit);
  const setup = setupOf(FIELD, [[member(a)], [member(b)]]);
  const state = createBattle(setup, params);
  put(state, 1, 2, 3, "right");
  put(state, 2, 5, 3, "left");
  return state;
}

const one = (state: BattleState) => state.participants[0]!;

const commands = (state: BattleState, action: Action) =>
  actionCommands(createMind(state, battleView(state), one(state)), action, {
    type: "always",
  });

/** A shot of participant 2 on the cell before participant 1, coming at it. */
function incoming(state: BattleState, dir: Dir = "left"): void {
  state.projectiles.push({
    id: state.nextId++,
    owner: 2,
    side: 1,
    cell: one(state).cell + 1,
    dir,
    points: 0,
    cellsLeft: 5,
    damage: 20,
    cellsPerSecond: 10,
    range: 6,
    fan: false,
    riposted: false,
  });
}

const dashOn: Edit = (p) => {
  p.kits.dodge.enabled = 1;
};

const movesOn: Edit = (p) => {
  p.kits.dodge.enabled = 1;
  p.gambits.dashMoves = 1;
};

describe("dodge with the dash (G-2)", () => {
  test("dashes out of the line when ready, else steps", () => {
    const state = duel("circle", "circle", dashOn);
    incoming(state);
    const [dash] = commands(state, { type: "dodge" })!;
    expect(dash).toMatchObject({ type: "dodge", id: 1 });
    expect(["up", "down"]).toContain((dash as { dir: Dir }).dir);
    one(state).kit.dodgeCooldownTicks = 5;
    expect(commands(state, { type: "dodge" })![0]).toMatchObject({
      type: "intent",
      attack: false,
    });
  });

  test("dashOnly: the dash or nothing", () => {
    const only: Action = { type: "dodge", dashOnly: true };
    const state = duel("circle", "circle", dashOn);
    incoming(state);
    expect(commands(state, only)![0]).toMatchObject({ type: "dodge" });
    one(state).kit.stunTicks = 3;
    expect(commands(state, only)).toBeNull();
    const off = duel("circle", "circle", () => {});
    incoming(off);
    expect(commands(off, only)).toBeNull();
  });

  test("toward: the dash closes on a far target, never overshooting", () => {
    const toward: Action = { type: "dodge", toward: { by: "nearest" } };
    const state = duel("square", "square", movesOn);
    put(state, 2, 8, 3, "left");
    expect(commands(state, toward)![0]).toMatchObject({
      type: "dodge",
      id: 1,
      dir: "right",
    });
    put(state, 2, 5, 3, "left");
    expect(commands(state, toward)).toBeNull();
    put(state, 2, 8, 3, "left");
    one(state).kit.dodgeCooldownTicks = 5;
    expect(commands(state, toward)).toBeNull();
  });

  test("away: the dash opens space, only with the dash ready", () => {
    const away: Action = { type: "dodge", away: { by: "nearest" } };
    const state = duel("circle", "square", movesOn);
    put(state, 2, 3, 3, "left");
    expect(commands(state, away)![0]).toMatchObject({
      type: "dodge",
      dir: expect.stringMatching(/^(left|up|down)$/),
    });
    one(state).kit.dodgeCooldownTicks = 5;
    expect(commands(state, away)).toBeNull();
    const off = duel("circle", "square", () => {});
    put(off, 2, 3, 3, "left");
    expect(commands(off, away)).toBeNull();
    // The dash is there, the switch is not: the rule passes.
    const noMoves = duel("circle", "square", dashOn);
    put(noMoves, 2, 3, 3, "left");
    expect(commands(noMoves, away)).toBeNull();
    const moves: Action = { type: "dodge", dashOnly: true, moves: true };
    incoming(noMoves);
    expect(commands(noMoves, moves)).toBeNull();
    const withMoves = duel("circle", "circle", movesOn);
    incoming(withMoves);
    expect(commands(withMoves, moves)![0]).toMatchObject({ type: "dodge" });
  });

  test("toward and away copy, and refuse both at once", () => {
    const always = { type: "always" };
    const target = { by: "nearest" };
    const list = [
      { when: always, then: { type: "dodge", toward: target } },
      {
        when: always,
        then: { type: "dodge", away: { by: "dna", dna: "square" } },
      },
    ];
    expect(copyGambits(list, 8)).toEqual(list);
    const both = [
      { when: always, then: { type: "dodge", toward: target, away: target } },
    ];
    expect(copyGambits(both, 8)).toBe("gambit 0: invalid action");
    const bad = [{ when: always, then: { type: "dodge", away: { by: "x" } } }];
    expect(copyGambits(bad, 8)).toBe("gambit 0: invalid action");
  });

  test("the list copies dashOnly and the new actions", () => {
    const always = { type: "always" };
    const target = { by: "nearest" };
    const list = [
      { when: always, then: { type: "dodge", dashOnly: true } },
      { when: always, then: { type: "dodge", dashOnly: false } },
      { when: always, then: { type: "charge", target } },
      { when: always, then: { type: "guard", target } },
      { when: always, then: { type: "fan", target } },
    ];
    expect(copyGambits(list, 8)).toEqual([
      list[0],
      { when: always, then: { type: "dodge" } },
      list[2],
      { when: always, then: { type: "guard" } },
      list[4],
    ]);
    const bad = [{ when: always, then: { type: "dodge", dashOnly: 1 } }];
    expect(copyGambits(bad, 8)).toBe("gambit 0: invalid action");
  });
});

/** Participant 1 plays `then` alone from (x, 3); 2 stands still at (7, 3). */
function playing(a: Dna, b: Dna, then: Action, edit: Edit, x = 2): BattleState {
  const state = duel(a, b, edit);
  put(state, 1, x, 3, "right");
  put(state, 2, 7, 3, "left");
  state.participants[1]!.controller = "human";
  one(state).gambits = [{ when: { type: "always" }, then }];
  return state;
}

/** Runs `ticks` of battle past its countdown. */
function fight(state: BattleState, ticks: number): BattleEvent[] {
  const countdown = state.params.start.countdownMs / 50;
  return run(state, countdown + ticks);
}

const first = <T extends BattleEvent["type"]>(events: BattleEvent[], type: T) =>
  events.find((e) => e.type === type) as Extract<BattleEvent, { type: T }>;

const nearest = { by: "nearest" } as const;

describe("charge (SQ-3, SQ-4)", () => {
  const on: Edit = (p) => {
    p.kits.strike.enabled = 1;
  };

  test("walks in holding Space, and the collision strikes", () => {
    const state = playing(
      "square",
      "circle",
      { type: "charge", target: nearest },
      on,
    );
    const events = fight(state, 100);
    expect(first(events, "charge")).toBeDefined();
    expect(first(events, "collision")).toBeDefined();
    expect(first(events, "strike").chargePermille).toBeGreaterThan(0);
  });

  test("is impossible next to the target, off, or in cooldown", () => {
    const then: Action = { type: "charge", target: nearest };
    const state = playing("square", "circle", then, on);
    expect(commands(state, then)).not.toBeNull();
    one(state).cooldownTicks = 10;
    expect(commands(state, then)).toBeNull();
    one(state).cooldownTicks = 0;
    put(state, 1, 6, 3, "right");
    expect(commands(state, then)).toBeNull();
    expect(
      commands(
        duel("square", "circle", () => {}),
        then,
      ),
    ).toBeNull();
  });
});

describe("guard (TR-1..TR-3)", () => {
  const on: Edit = (p) => {
    p.kits.guard.enabled = 1;
  };

  test("faces a coming shot, holds, reflects it and releases", () => {
    const state = playing("triangle", "circle", { type: "guard" }, on);
    put(state, 1, 2, 3, "up");
    state.tick = state.params.start.countdownMs / 50;
    state.projectiles.push({
      id: state.nextId++,
      owner: 2,
      side: 1,
      cell: one(state).cell + 5,
      dir: "left",
      points: 0,
      cellsLeft: 8,
      damage: 20,
      cellsPerSecond: 10,
      range: 9,
      fan: false,
      riposted: false,
    });
    const events = run(state, 40);
    expect(first(events, "reflected")).toBeDefined();
    expect(one(state).hp).toBe(one(state).maxHp);
    expect(one(state).kit.guard).toBe(false);
    expect(one(state).intent.attack).toBe(false);
  });

  test("is impossible with nothing coming or in cooldown", () => {
    const then: Action = { type: "guard" };
    const state = playing("triangle", "circle", then, on);
    expect(commands(state, then)).toBeNull();
    incoming(state);
    expect(commands(state, then)).not.toBeNull();
    one(state).kit.skillCooldownTicks = 5;
    expect(commands(state, then)).toBeNull();
  });
});

describe("fan (CI-1, CI-2)", () => {
  const on: Edit = (p) => {
    p.kits.fan.enabled = 1;
  };
  const then: Action = { type: "fan", target: nearest };

  test("holds until the range reaches the target, and hits it", () => {
    const state = playing("circle", "square", then, on, 2);
    const events = fight(state, 100);
    expect(first(events, "fan").range).toBeGreaterThanOrEqual(5);
    expect(first(events, "hit")).toBeDefined();
  });

  test("lines the target up in a diagonal lane too", () => {
    const state = playing("circle", "square", then, on, 4);
    put(state, 1, 4, 2, "right");
    const [turn] = commands(state, then)!;
    expect(turn).toEqual({ type: "face", id: 1, dir: "right" });
  });

  test("is impossible in cooldown or off", () => {
    const state = playing("circle", "square", then, on);
    one(state).kit.skillCooldownTicks = 5;
    expect(commands(state, then)).toBeNull();
    expect(
      commands(
        duel("circle", "square", () => {}),
        then,
      ),
    ).toBeNull();
  });
});

describe("a melee reach of 2 (G-4)", () => {
  const on: Edit = (p) => {
    p.dna.triangle.projectileCellsPerSecond = 0;
    p.dna.triangle.range = 2;
  };

  test("attack stops within reach and strikes from there", () => {
    const then: Action = { type: "attack", target: nearest };
    const state = playing("triangle", "square", then, on);
    const events = fight(state, 100);
    expect(first(events, "hit")).toBeDefined();
    expect(state.projectiles).toEqual([]);
    expect(Math.abs((one(state).cell % 9) - 7)).toBe(2);
  });

  test("the berth from a long-reach melee triangle counts its reach", () => {
    const cells = (edit: Edit) => {
      const state = duel("circle", "triangle", edit);
      const mind = createMind(state, battleView(state), one(state));
      return meleeReach(mind).size;
    };
    expect(cells(() => {})).toBe(0);
    expect(cells(on)).toBeGreaterThan(0);
  });
});
