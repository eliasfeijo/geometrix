// The triangle's Shadow Step (arcane duelist spec section 5.6, B-30..B-38a,
// B-50; the teleport of R22), on text arenas.

import { describe, expect, test } from "vitest";
import type { BattleEvent } from "../src/events.ts";
import type { Dna } from "../src/params.ts";
import { restoreBattle, serializeBattle } from "../src/serialize.ts";
import { createBattle } from "../src/setup.ts";
import type { BattleState, Participant } from "../src/state.ts";
import { stepBattle } from "../src/step.ts";
import { battleView } from "../src/view.ts";
import {
  FIELD,
  humans,
  member,
  paramsWith,
  put,
  setupOf,
  xyOf,
} from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

/** 1 000 ms: the Shadow Step's window. */
const WINDOW = 20;
/** 3 000 ms: the triangle's dodge cooldown in the test params. */
const DODGE_COOLDOWN = 60;

const duelist: Edit = (p) => {
  p.kits.dodge.enabled = 1;
  p.kits.guard.enabled = 1;
  p.kits.shadowStep.enabled = 1;
  p.dna.triangle.projectileCellsPerSecond = 0;
  p.dna.triangle.range = 1;
};

/**
 * The triangle (1) at (4, 3) facing left; the others (ids 2, …) from (3, 3)
 * leftwards facing right, unless `placed`. Everyone human.
 */
function arena(
  others: Dna[],
  edit: Edit = () => {},
  placed: [number, number][] = [],
  rows: string[] = FIELD,
): BattleState {
  const params = paramsWith((p) => {
    duelist(p);
    edit(p);
  });
  const setup = setupOf(rows, [
    [member("triangle")],
    others.map((dna) => member(dna)),
  ]);
  const state = humans(createBattle(setup, params));
  put(state, 1, 4, 3, "left");
  others.forEach((_, i) => {
    const [x, y] = placed[i] ?? [3 - i, 3];
    put(state, i + 2, x, y, "right");
  });
  return state;
}

const triangle = (state: BattleState): Participant => state.participants[0]!;
const byId = (state: BattleState, id: number): Participant =>
  state.participants.find((p) => p.id === id)!;
const tap = (id: number) => [
  { type: "intent", id, move: null, attack: true },
  { type: "attackOnce", id },
  { type: "intent", id, move: null, attack: false },
];
const dodge = (id: number, dir: string) => ({ type: "dodge", id, dir });
const of = <T extends BattleEvent["type"]>(events: BattleEvent[], type: T) =>
  events.filter((e): e is Extract<BattleEvent, { type: T }> => e.type === type);

function play(
  state: BattleState,
  until: number,
  script: Record<number, unknown[]> = {},
): BattleEvent[] {
  const events: BattleEvent[] = [];
  while (state.tick < until) {
    events.push(...stepBattle(state, script[state.tick] ?? []));
  }
  return events;
}

/** A live Shadow Step against participant 2, as stage 6 would open it. */
function opened(state: BattleState): BattleState {
  triangle(state).kit.opportunity = {
    kind: "shadowStep",
    target: 2,
    expiresTick: state.tick + WINDOW,
  };
  return state;
}

describe("the opportunity (B-30, B-31, B-32, R12)", () => {
  test("a basic melee hit on a survivor opens it, with the dodge ready", () => {
    const state = arena(["square"]);
    const events = play(state, 1, { 0: tap(1) });
    expect(of(events, "hit")).toMatchObject([{ target: { id: 2 } }]);
    expect(triangle(state).kit.opportunity).toEqual({
      kind: "shadowStep",
      target: 2,
      expiresTick: WINDOW,
    });
    // The view says where a step would land now (R22).
    expect(battleView(state).participants[0]!.kit.opportunity).toEqual({
      kind: "shadowStep",
      target: 2,
      expiresTick: WINDOW,
      landing: { cell: 3 * 9 + 2, facing: "right" },
    });
  });

  test("the guard's reflection that hits opens it (R22)", () => {
    // A circle at (1, 3) shoots at the triangle's raised guard; the shot
    // goes back as the triangle's and hits it.
    const state = arena(["circle"], () => {}, [[1, 3]]);
    const guard = [{ type: "intent", id: 1, move: null, attack: true }];
    play(state, 4, { 0: guard });
    const events = play(state, 20, { 4: tap(2) });
    expect(of(events, "reflected")).toHaveLength(1);
    expect(of(events, "hit")).toMatchObject([
      { by: { id: 1 }, target: { id: 2 } },
    ]);
    expect(triangle(state).kit.opportunity).toMatchObject({
      kind: "shadowStep",
      target: 2,
    });
  });

  test.each([
    [0, true],
    // Counted down in stage 3a: ready by stage 6 of the same tick.
    [1, true],
    [2, false],
  ])(
    "with %i ticks of dodge cooldown at the start of the tick: opened %s",
    (cooldown, open) => {
      const state = arena(["square"]);
      triangle(state).kit.dodgeCooldownTicks = cooldown;
      play(state, 1, { 0: tap(1) });
      expect(triangle(state).kit.opportunity !== null).toBe(open);
    },
  );

  test("none with the switch off, nor with the dodge off", () => {
    for (const edit of [
      (p: Parameters<Edit>[0]) => (p.kits.shadowStep.enabled = 0),
      (p: Parameters<Edit>[0]) => {
        p.kits.shadowStep.enabled = 0;
        p.kits.dodge.enabled = 0;
      },
    ]) {
      const state = arena(["square"], edit);
      play(state, 1, { 0: tap(1) });
      expect(triangle(state).kit.opportunity).toBeNull();
    }
  });

  test("none from a blow that kills, nor from a square's blow", () => {
    const killed = arena(["square"]);
    byId(killed, 2).hp = 20;
    play(killed, 1, { 0: tap(1) });
    expect(killed.participants).toHaveLength(1);
    expect(triangle(killed).kit.opportunity).toBeNull();
    // A square hitting the triangle: only the triangle's hits open it.
    const square = arena(["square"]);
    const events = play(square, 1, { 0: tap(2) });
    expect(of(events, "hit")).toMatchObject([{ target: { id: 1 } }]);
    expect(byId(square, 2).kit.opportunity).toBeNull();
  });

  test("none from a blow on a guard, which takes no HP", () => {
    const state = arena(["triangle"], (p) => (p.kits.guard.blocksMelee = 1));
    byId(state, 2).kit.guard = true;
    byId(state, 2).kit.pressed = 10;
    byId(state, 2).kit.held = 5;
    byId(state, 2).intent.attack = true;
    const events = play(state, 1, { 0: tap(1) });
    expect(of(events, "blocked")).toHaveLength(1);
    expect(triangle(state).kit.opportunity).toBeNull();
  });

  test("a wound-up basic blow opens it at its impact", () => {
    const state = arena(["square"], (p) => (p.dna.triangle.windupMs = 250));
    play(state, 5, { 0: tap(1) });
    expect(triangle(state).kit.opportunity).toBeNull();
    const events = play(state, 6);
    expect(of(events, "hit")).toMatchObject([{ tick: 5 }]);
    expect(triangle(state).kit.opportunity).toMatchObject({
      kind: "shadowStep",
      expiresTick: 5 + WINDOW,
    });
  });

  test("a melee Riposte that hits opens it (B-31), in place of nothing", () => {
    const state = arena(["square"], (p) => {
      p.kits.parry.enabled = 1;
      p.kits.riposte.enabled = 1;
      p.dna.square.windupMs = 450;
    });
    // The square's blow at 9, parried; the Riposte at 11.
    play(state, 10, { 0: tap(2), 8: tap(1) });
    expect(triangle(state).kit.opportunity).toMatchObject({ kind: "melee" });
    const events = play(state, 12, { 11: tap(1) });
    expect(of(events, "riposte")).toHaveLength(1);
    expect(of(events, "hit")).toMatchObject([{ damage: 50 }]);
    expect(triangle(state).kit.opportunity).toEqual({
      kind: "shadowStep",
      target: 2,
      expiresTick: 11 + WINDOW,
    });
  });

  test("a press does not take it: the tap attacks and the slot stays", () => {
    const state = opened(arena(["square"]));
    const events = play(state, 1, { 0: tap(1) });
    expect(of(events, "hit")).toHaveLength(1);
    // The hit opened a new one, newest first (B-32).
    expect(triangle(state).kit.opportunity).toMatchObject({
      kind: "shadowStep",
      target: 2,
    });
  });

  test("it expires at o + 20, before the commands", () => {
    const state = arena(["square"]);
    play(state, 1, { 0: tap(1) });
    const late = play(state, WINDOW + 1, { [WINDOW]: [dodge(1, "left")] });
    expect(of(late, "shadowStep")).toEqual([]);
    expect(of(late, "dodge")).toHaveLength(1);
    const state2 = arena(["square"]);
    play(state2, 1, { 0: tap(1) });
    const inTime = play(state2, WINDOW, { [WINDOW - 1]: [dodge(1, "left")] });
    expect(of(inTime, "shadowStep")).toHaveLength(1);
  });

  test("a dodge used in the window ends it (B-37)", () => {
    const state = arena(["square"]);
    play(state, 1, { 0: tap(1) });
    const events = play(state, 2, { 1: [dodge(1, "up")] });
    expect(of(events, "dodge")).toHaveLength(1);
    expect(triangle(state).kit.opportunity).toBeNull();
  });
});

describe("the step (B-33..B-38a)", () => {
  test("against a target facing the triangle: over its cell, facing its way", () => {
    const state = arena(["square"]);
    play(state, 1, { 0: tap(1) });
    const events = play(state, 2, { 1: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toMatchObject([
      {
        participant: { id: 1 },
        target: { id: 2 },
        from: 3 * 9 + 4,
        cell: 3 * 9 + 2,
        dir: "right",
      },
    ]);
    expect(of(events, "dodge")).toEqual([]);
    expect(xyOf(state, 1)).toEqual([2, 3]);
    expect(triangle(state).facing).toBe("right");
    expect(triangle(state).kit).toMatchObject({
      dash: null,
      // The slot now holds the instant blow (owner, AD2).
      opportunity: { kind: "shadowStrike", expiresTick: 1 + WINDOW },
      // Counted down once already, in this tick's stage 3a, as a dodge's.
      dodgeCooldownTicks: DODGE_COOLDOWN - 1,
    });
  });

  test("against a target facing sideways: beside it, facing its way", () => {
    const state = opened(arena(["square"]));
    byId(state, 2).facing = "up";
    play(state, 1, { 0: [dodge(1, "left")] });
    expect(xyOf(state, 1)).toEqual([3, 4]);
    expect(triangle(state).facing).toBe("up");
  });

  test("against a target facing away, two cells off: the cell between", () => {
    const state = opened(arena(["square"]));
    put(state, 1, 5, 3, "left");
    byId(state, 2).facing = "left";
    play(state, 1, { 0: [dodge(1, "left")] });
    expect(xyOf(state, 1)).toEqual([4, 3]);
    expect(triangle(state).facing).toBe("left");
  });

  test("on D already, it only turns", () => {
    const state = opened(arena(["square"]));
    // The triangle at (4, 3) facing up, the square at (3, 3) facing left.
    triangle(state).facing = "up";
    byId(state, 2).facing = "left";
    // Up from (4, 3) is not towards the target: a normal dodge.
    expect(
      of(play(opened(arena(["square"])), 1, { 0: [dodge(1, "up")] }), "dodge"),
    ).toHaveLength(1);
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toMatchObject([
      { from: 3 * 9 + 4, cell: 3 * 9 + 4, dir: "left" },
    ]);
    expect(xyOf(state, 1)).toEqual([4, 3]);
    expect(triangle(state).facing).toBe("left");
  });

  /** The rock arena: a rock at (4, 3). */
  const ROCK = [
    ".........",
    ".........",
    ".1.....2.",
    ".1..#..2.",
    ".1.....2.",
    ".........",
    ".........",
  ];

  test.each([
    ["a creature", FIELD],
    ["rock", ROCK],
  ])(
    "far away, past %s: it teleports, with no reach and no path (R22)",
    (_, rows) => {
      // The square at (2, 3) facing right; between it and the triangle at
      // (7, 3), a circle at (5, 3) (and on ROCK, the rock at (4, 3)).
      const state = opened(
        arena(
          ["square", "circle"],
          () => {},
          [
            [2, 3],
            [5, 3],
          ],
          rows,
        ),
      );
      put(state, 1, 7, 3, "left");
      const events = play(state, 1, { 0: [dodge(1, "left")] });
      expect(of(events, "shadowStep")).toMatchObject([
        { from: 3 * 9 + 7, cell: 3 * 9 + 1, dir: "right" },
      ]);
      expect(xyOf(state, 1)).toEqual([1, 3]);
    },
  );

  test.each([
    ["left", true],
    ["up", true],
    ["right", false],
    ["down", false],
  ])(
    "a target up and to the left, a dodge %s: a step %s (roughly towards it, R22)",
    (dir, step) => {
      const state = opened(arena(["square"], () => {}, [[3, 3]]));
      put(state, 1, 6, 5, "left");
      const events = play(state, 1, { 0: [dodge(1, dir)] });
      expect(of(events, "shadowStep")).toHaveLength(step ? 1 : 0);
      expect(of(events, "dodge")).toHaveLength(step ? 0 : 1);
    },
  );

  test("straight above it, a dodge sideways is a normal dodge (R22)", () => {
    const state = opened(arena(["square"], () => {}, [[3, 3]]));
    put(state, 1, 3, 6, "up");
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toEqual([]);
    expect(of(events, "dodge")).toMatchObject([{ dir: "left" }]);
  });

  /**
   * The square at (3, 3) facing right, so behind it is (2, 3) and its sides
   * (3, 2) and (3, 4); the circle (3) and the second square (4) placed by
   * `blockers` (off the way at (8, 0) and (8, 6) when not needed).
   */
  function sides(
    blockers: [number, number][],
    rows: string[] = FIELD,
  ): BattleState {
    const parked: [number, number][] = [
      [8, 0],
      [8, 6],
    ];
    return opened(
      arena(
        ["square", "circle", "square"],
        () => {},
        [[3, 3], ...[0, 1].map((i) => blockers[i] ?? parked[i]!)],
        rows,
      ),
    );
  }

  test("behind taken: the side nearer the triangle, facing the target (R22)", () => {
    const state = sides([[2, 3]]);
    put(state, 1, 5, 4, "left");
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toMatchObject([
      { cell: 4 * 9 + 3, dir: "up" },
    ]);
    expect(xyOf(state, 1)).toEqual([3, 4]);
    expect(triangle(state).facing).toBe("up");
  });

  test("both sides as near: the fixed order, the upper one first (R22)", () => {
    const state = sides([[2, 3]]);
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toMatchObject([
      { cell: 2 * 9 + 3, dir: "down" },
    ]);
  });

  test("behind on rock or off the arena: a side (R22)", () => {
    const rock = [...FIELD];
    rock[3] = ".1#....2.";
    const onRock = sides([], rock);
    expect(
      of(play(onRock, 1, { 0: [dodge(1, "left")] }), "shadowStep"),
    ).toMatchObject([{ cell: 2 * 9 + 3 }]);
    const edge = opened(arena(["square"], () => {}, [[0, 3]]));
    expect(
      of(play(edge, 1, { 0: [dodge(1, "left")] }), "shadowStep"),
    ).toMatchObject([{ cell: 2 * 9 + 0, dir: "down" }]);
  });

  test("the side the triangle stands on: it only turns to face (R22)", () => {
    const state = sides([[2, 3]]);
    put(state, 1, 3, 4, "left");
    const events = play(state, 1, { 0: [dodge(1, "up")] });
    expect(of(events, "shadowStep")).toMatchObject([
      { from: 4 * 9 + 3, cell: 4 * 9 + 3, dir: "up" },
    ]);
    expect(triangle(state).facing).toBe("up");
  });

  test("behind and both sides taken: a normal dodge, never the front (R22, B-36)", () => {
    const taken: [number, number][] = [
      [2, 3],
      [3, 2],
    ];
    // Behind and the upper side taken: the lower side, (3, 4), is left.
    const open = sides(taken);
    expect(battleView(open).participants[0]!.kit.opportunity).toMatchObject({
      landing: { cell: 4 * 9 + 3, facing: "up" },
    });
    // With a rock on (3, 4) too, only the front, (4, 3), is free.
    const rocks = [...FIELD];
    rocks[4] = ".1.#...2.";
    const blocked = sides(taken, rocks);
    put(blocked, 1, 5, 3, "left");
    expect(battleView(blocked).participants[0]!.kit.opportunity).toMatchObject({
      landing: null,
    });
    const events = play(blocked, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toEqual([]);
    expect(of(events, "dodge")).toMatchObject([{ dir: "left" }]);
    expect(triangle(blocked).kit.dash).not.toBeNull();
    expect(triangle(blocked).kit.opportunity).toBeNull();
  });

  test("the target's own cell is passed: the step lands past it (C6)", () => {
    const state = opened(arena(["square"]));
    put(state, 1, 5, 3, "left");
    // The square at (3, 3) facing right, towards the triangle: D is (2, 3).
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toHaveLength(1);
    expect(xyOf(state, 1)).toEqual([2, 3]);
  });

  test("the wrong way: a normal dodge (B-33)", () => {
    const state = opened(arena(["square"]));
    const events = play(state, 1, { 0: [dodge(1, "right")] });
    expect(of(events, "shadowStep")).toEqual([]);
    expect(of(events, "dodge")).toMatchObject([{ dir: "right" }]);
  });

  test("the dodge's own refusals come first (B-33)", () => {
    const state = opened(arena(["square"]));
    triangle(state).kit.stunTicks = 3;
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toEqual([]);
    expect(xyOf(state, 1)).toEqual([4, 3]);
    expect(triangle(state).kit.opportunity).not.toBeNull();
  });

  test("a target gone: a normal dodge", () => {
    const state = opened(arena(["square"]));
    triangle(state).kit.opportunity = {
      kind: "shadowStep",
      target: 99,
      expiresTick: WINDOW,
    };
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "dodge")).toHaveLength(1);
  });

  test("it drops the guard, resets the bar and cancels a wind-up (B-38)", () => {
    const state = opened(
      arena(["square"], (p) => (p.dna.triangle.windupMs = 250)),
    );
    triangle(state).kit.guard = true;
    triangle(state).kit.held = 7;
    triangle(state).kit.windup = {
      id: 50,
      dir: "left",
      impactTick: 3,
      damage: 20,
      stunTicks: 0,
      breakGuard: false,
    };
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(events.map((e) => e.type)).toEqual([
      "windupCancelled",
      "guard",
      "shadowStep",
    ]);
    expect(triangle(state).kit).toMatchObject({
      guard: false,
      held: 0,
      windup: null,
    });
  });

  test("the load stretches its cooldown as the dodge's (B-38)", () => {
    const state = opened(arena(["square"]));
    triangle(state).carry = { materia: 20, cristal: 0 };
    play(state, 1, { 0: [dodge(1, "left")] });
    // A full bag: 3 000 ms × 2, less this tick's stage 3a.
    expect(triangle(state).kit.dodgeCooldownTicks).toBe(2 * DODGE_COOLDOWN - 1);
  });

  test("no invulnerability: a blow on the step's tick lands (R12)", () => {
    // A second square at (1, 3) facing right: D (2, 3) is in front of it.
    const state = opened(
      arena(["square", "square"], () => {}, [
        [3, 3],
        [1, 3],
      ]),
    );
    const events = play(state, 1, { 0: [dodge(1, "left"), ...tap(3)] });
    expect(of(events, "shadowStep")).toHaveLength(1);
    expect(of(events, "hit")).toMatchObject([
      { by: { id: 3 }, target: { id: 1 } },
    ]);
    // A normal dodge out of the same blow escapes it (DG-2).
    const dodged = arena(["square"], () => {}, [[3, 3]]);
    put(dodged, 1, 4, 3, "left");
    put(dodged, 2, 3, 3, "right");
    const escaped = play(dodged, 1, { 0: [dodge(1, "up"), ...tap(2)] });
    expect(of(escaped, "hit")).toEqual([]);
  });

  test("the held key no longer turns it away (B-38a)", () => {
    const state = opened(arena(["square"]));
    const walk = { type: "intent", id: 1, move: "left", attack: false };
    play(state, 1, { 0: [walk, dodge(1, "left")] });
    expect(triangle(state).intent.move).toBeNull();
    expect(triangle(state).facing).toBe("right");
    play(state, 10);
    expect(xyOf(state, 1)).toEqual([2, 3]);
    expect(triangle(state).facing).toBe("right");
    // A new key press walks again.
    play(state, 11, { 10: [{ ...walk, move: "up" }] });
    expect(triangle(state).facing).toBe("up");
  });

  test("serialize and restore with the slot open replay the same", () => {
    const state = arena(["square"]);
    play(state, 1, { 0: tap(1) });
    const copy = restoreBattle(serializeBattle(state));
    const script = { 2: [dodge(1, "left")], 3: tap(1) };
    play(state, 8, script);
    play(copy, 8, script);
    expect(serializeBattle(copy)).toBe(serializeBattle(state));
    expect(xyOf(state, 1)).toEqual([2, 3]);
  });
});

describe("the instant blow after the step (owner, AD2)", () => {
  /** The triangle hits at 0 and steps behind the square at 2. */
  function stepped(edit: Edit = () => {}): BattleState {
    const state = arena(["square"], (p) => {
      p.backstab.enabled = 1;
      p.dna.triangle.windupMs = 250;
      edit(p);
    });
    // A wound-up hit at 5, the step at 6.
    play(state, 7, { 0: tap(1), 6: [dodge(1, "left")] });
    expect(xyOf(state, 1)).toEqual([2, 3]);
    return state;
  }

  test("a press lands at once, inside the cooldown, from behind: ×2", () => {
    const state = stepped();
    // The first blow's cooldown (16 ticks from 0) still runs at 8.
    expect(triangle(state).cooldownTicks).toBeGreaterThan(0);
    const events = play(state, 9, { 8: tap(1) });
    expect(of(events, "windup")).toEqual([]);
    expect(of(events, "hit")).toMatchObject([
      { tick: 8, target: { id: 2 }, damage: 40, backstab: true },
    ]);
    // It restarts the cooldown and is consumed.
    expect(triangle(state).cooldownTicks).toBe(16);
    expect(triangle(state).kit.opportunity).toBeNull();
  });

  test("a target that turned around takes it from the front", () => {
    const state = stepped();
    const events = play(state, 9, {
      7: [{ type: "face", id: 2, dir: "left" }],
      8: tap(1),
    });
    expect(of(events, "hit")).toMatchObject([{ damage: 20 }]);
    expect(of(events, "hit")[0]).not.toHaveProperty("backstab");
  });

  test("a press at the window's last tick strikes; past it, a wound-up tap", () => {
    const last = stepped();
    const inTime = play(last, 6 + WINDOW, { [5 + WINDOW]: tap(1) });
    expect(of(inTime, "windup")).toEqual([]);
    expect(of(inTime, "hit")).toMatchObject([{ tick: 5 + WINDOW }]);
    const late = stepped();
    const events = play(late, 6 + WINDOW + 6, { [6 + WINDOW]: tap(1) });
    expect(of(events, "windup")).toHaveLength(1);
  });

  test("with strikeWindowMs 0 the step leaves the slot empty", () => {
    const state = stepped((p) => (p.kits.shadowStep.strikeWindowMs = 0));
    expect(triangle(state).kit.opportunity).toBeNull();
    const events = play(state, 9, { 8: tap(1) });
    expect(of(events, "hit")).toEqual([]);
  });

  test("a blow the guard faces is blocked, and spent", () => {
    const state = stepped((p) => (p.kits.guard.blocksMelee = 1));
    // The square cannot guard: put a triangle's guard on it to test the rule.
    const square = byId(state, 2);
    square.kit.skill = "guard";
    square.facing = "left";
    square.kit.guard = true;
    square.kit.pressed = 10;
    square.kit.held = 5;
    square.intent.attack = true;
    const events = play(state, 9, { 8: tap(1) });
    expect(of(events, "blocked")).toHaveLength(1);
    expect(triangle(state).kit.opportunity).toBeNull();
  });
});

describe("the root after the step (R23, a hypothesis)", () => {
  /**
   * The triangle steps behind the square at tick 0 (to (2, 3)), while the
   * square, at (3, 3) facing right, starts walking up. Returns the square's
   * cells after each tick and every event.
   */
  function rooted(edit: Edit = () => {}, square: unknown[] = []) {
    const state = opened(arena(["square"], edit));
    const walk = { type: "intent", id: 2, move: "up", attack: false };
    const cells: number[] = [];
    const events: BattleEvent[] = [];
    while (state.tick < 6) {
      const commands =
        state.tick === 0 ? [dodge(1, "left"), walk, ...square] : [];
      events.push(...stepBattle(state, commands));
      cells.push(byId(state, 2).cell);
    }
    return { state, cells, events };
  }

  test("150 ms: the target holds its cell three ticks, then walks", () => {
    const { cells, events } = rooted();
    expect(of(events, "shadowStep")).toHaveLength(1);
    const start = 3 * 9 + 3;
    expect(cells.slice(0, 3)).toEqual([start, start, start]);
    expect(cells[3]).toBe(2 * 9 + 3);
  });

  test("it turns at once with the walking key: a side, no back, to strike", () => {
    const { state } = rooted();
    expect(byId(state, 2).facing).toBe("up");
  });

  test("100 ms: two ticks", () => {
    const { cells } = rooted((p) => (p.kits.shadowStep.rootMs = 100));
    expect(cells[1]).toBe(3 * 9 + 3);
    expect(cells[2]).toBe(2 * 9 + 3);
  });

  test("0 ms roots nothing: it walks on the step's tick", () => {
    const { cells } = rooted((p) => (p.kits.shadowStep.rootMs = 0));
    expect(cells[0]).toBe(2 * 9 + 3);
  });

  test("the view shows it, and only on the target", () => {
    const state = opened(arena(["square"]));
    stepBattle(state, [dodge(1, "left")]);
    const view = battleView(state);
    // Set to 3 in stage 1, one tick counted down in stage 4.
    expect(view.participants.map((p) => p.kit.rootTicks)).toEqual([0, 2]);
  });

  test("the rooted target may still dodge out", () => {
    const { state, events } = rooted(
      (p) => (p.kits.dodge.enabled = 1),
      [dodge(2, "down")],
    );
    expect(of(events, "dodge")).toMatchObject([
      { tick: 0, participant: { id: 2 } },
    ]);
    expect(xyOf(state, 2)[1]).toBeGreaterThan(3);
  });

  test("the rooted target may still attack and guard", () => {
    const attack = arena(["square"]);
    opened(attack);
    // The square faces right, at the triangle's landing: it turns on it
    // with Shift (face) and strikes at once.
    const events = play(attack, 2, {
      0: [dodge(1, "left")],
      1: [{ type: "face", id: 2, dir: "left" }, ...tap(2)],
    });
    expect(of(events, "hit")).toMatchObject([
      { tick: 1, by: { id: 2 }, target: { id: 1 } },
    ]);
    const guard = opened(arena(["triangle"]));
    const held = [{ type: "intent", id: 2, move: null, attack: true }];
    const guarded = play(guard, 8, { 0: [dodge(1, "left"), ...held] });
    expect(of(guarded, "guard")).toMatchObject([
      { participant: { id: 2 }, up: true },
    ]);
  });
});
