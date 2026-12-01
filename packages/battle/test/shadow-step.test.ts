// The triangle's Shadow Step (arcane duelist spec section 5.6, B-30..B-38a,
// B-50), on text arenas.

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
    expect(battleView(state).participants[0]!.kit.opportunity).toEqual({
      kind: "shadowStep",
      target: 2,
      expiresTick: WINDOW,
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
      opportunity: null,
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

  test.each([
    ["on rock", [".........", ".........", ".1.....2.", "#1.....2."]],
    ["off the arena", FIELD],
    ["taken", FIELD],
  ])("D %s: a normal dodge (B-36)", (name, rows) => {
    const full = [...rows, ...FIELD.slice(rows.length)];
    const state = opened(
      arena(
        ["square", "circle"],
        () => {},
        [
          [1, 3],
          [6, 6],
        ],
        full,
      ),
    );
    put(state, 1, 2, 3, "left");
    if (name === "off the arena") put(state, 2, 0, 3, "right");
    if (name === "taken") put(state, 3, 0, 3, "up");
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toEqual([]);
    expect(of(events, "dodge")).toMatchObject([{ dir: "left" }]);
    expect(triangle(state).kit.dash).not.toBeNull();
    expect(triangle(state).kit.opportunity).toBeNull();
  });

  test("a creature or rock on the path: a normal dodge (B-35)", () => {
    const blocked = opened(
      arena(["square", "circle"], () => {}, [
        [3, 3],
        [4, 3],
      ]),
    );
    put(blocked, 1, 5, 3, "left");
    const events = play(blocked, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toEqual([]);
    expect(of(events, "dodge")).toHaveLength(1);
    const rock = [
      ".........",
      ".........",
      ".1.....2.",
      ".1..#..2.",
      ".1.....2.",
      ".........",
      ".........",
    ];
    const walled = opened(arena(["square"], () => {}, [[3, 3]], rock));
    put(walled, 1, 5, 3, "left");
    const past = play(walled, 1, { 0: [dodge(1, "left")] });
    expect(of(past, "shadowStep")).toEqual([]);
  });

  test("the target's own cell is passed: the step lands past it (C6)", () => {
    const state = opened(arena(["square"]));
    put(state, 1, 5, 3, "left");
    // The square at (3, 3) facing right, towards the triangle: D is (2, 3).
    const events = play(state, 1, { 0: [dodge(1, "left")] });
    expect(of(events, "shadowStep")).toHaveLength(1);
    expect(xyOf(state, 1)).toEqual([2, 3]);
  });

  test.each([
    ["the wrong way", "right", [3, 3]],
    ["out of range", "left", [1, 3]],
  ])("%s: a normal dodge (B-33)", (_, dir, at) => {
    const state = opened(arena(["square"], () => {}, [at as [number, number]]));
    const events = play(state, 1, { 0: [dodge(1, dir)] });
    expect(of(events, "shadowStep")).toEqual([]);
    expect(of(events, "dodge")).toMatchObject([{ dir }]);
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
