// The triangle's Ripostes (arcane duelist spec sections 5.4, 5.5, 5.8;
// B-18..B-29a, B-45, B-50), on text arenas.

import { describe, expect, test } from "vitest";
import type { BattleEvent } from "../src/events.ts";
import type { Dna } from "../src/params.ts";
import { parryThreats, projectileImpact } from "../src/parry.ts";
import { restoreBattle, serializeBattle } from "../src/serialize.ts";
import { createBattle } from "../src/setup.ts";
import type { BattleState, Participant } from "../src/state.ts";
import { stepBattle } from "../src/step.ts";
import { battleView } from "../src/view.ts";
import { FIELD, humans, member, paramsWith, put, setupOf } from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

/** 450 ms at 20 ticks per second: the square's wind-up here. */
const WINDUP = 9;
/** 1 000 ms: the Riposte's window. */
const WINDOW = 20;

const duelist: Edit = (p) => {
  p.kits.guard.enabled = 1;
  p.kits.parry.enabled = 1;
  p.kits.riposte.enabled = 1;
  p.dna.square.windupMs = 450;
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
): BattleState {
  const params = paramsWith((p) => {
    duelist(p);
    edit(p);
  });
  const setup = setupOf(FIELD, [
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
const intent = (id: number, attack: boolean) => ({
  type: "intent",
  id,
  move: null,
  attack,
});
const tap = (id: number) => [
  intent(id, true),
  { type: "attackOnce", id },
  intent(id, false),
];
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

/** The square taps at 0 and the triangle parries its blow, at tick 9. */
const MELEE_PARRY = { 0: tap(2), [WINDUP - 1]: tap(1) };

describe("the melee Riposte (B-18..B-22)", () => {
  test("a melee Parry opens it; the press hits at once for 2.5× (R10)", () => {
    const state = arena(["square"]);
    play(state, WINDUP + 1, MELEE_PARRY);
    expect(triangle(state).kit.opportunity).toEqual({
      kind: "melee",
      target: 2,
      expiresTick: WINDUP + WINDOW,
    });
    const events = play(state, 12, { 11: tap(1) });
    expect(of(events, "riposte")).toMatchObject([
      { tick: 11, participant: { id: 1 }, kind: "melee", dir: "left" },
    ]);
    // floor(20 × 2500 / 1000).
    expect(of(events, "hit")).toMatchObject([
      { tick: 11, target: { id: 2 }, damage: 50 },
    ]);
    expect(of(events, "attacked")).toEqual([]);
    expect(of(events, "windup")).toEqual([]);
    // The attack's cooldown restarted: 800 ms.
    expect(triangle(state).cooldownTicks).toBe(16);
    expect(triangle(state).kit.opportunity).toBeNull();
  });

  test("it ignores the attack's cooldown (B-19)", () => {
    // A tap at 0, before any threat, starts the 16-tick cooldown.
    const state = arena(["square"]);
    const events = play(state, 12, {
      ...MELEE_PARRY,
      0: [...tap(2), ...tap(1)],
      11: tap(1),
    });
    expect(of(events, "hit").map((e) => [e.tick, e.damage])).toEqual([
      [0, 20],
      [11, 50],
    ]);
  });

  test.each([
    [WINDUP + WINDOW - 1, true],
    [WINDUP + WINDOW, false],
  ])("a press at tick %i: a Riposte %s (the window)", (tick, riposted) => {
    const state = arena(["square"]);
    const events = play(state, tick + 6, { ...MELEE_PARRY, [tick]: tap(1) });
    expect(of(events, "riposte")).toHaveLength(riposted ? 1 : 0);
    // Past the window, the press is the normal tap.
    expect(of(events, "hit")).toMatchObject([
      { target: { id: 2 }, damage: riposted ? 50 : 20 },
    ]);
  });

  test("it is consumed by one press (B-21)", () => {
    const state = arena(["square"]);
    const events = play(state, 15, {
      ...MELEE_PARRY,
      11: tap(1),
      13: tap(1),
    });
    expect(of(events, "riposte")).toHaveLength(1);
    expect(of(events, "hit")).toHaveLength(1);
  });

  test("the target gone from the front: discarded, a normal press (B-22)", () => {
    const state = arena(["square"]);
    play(state, WINDUP + 1, MELEE_PARRY);
    put(state, 2, 1, 3);
    const events = play(state, 12, { 10: tap(1) });
    expect(of(events, "riposte")).toEqual([]);
    expect(triangle(state).kit.opportunity).toBeNull();
    expect(of(events, "windup")).toEqual([]);
    expect(of(events, "attacked")).toMatchObject([{ participant: { id: 1 } }]);
  });

  test("discarded for a target out of front, the press parries (B-45)", () => {
    // 2 parried; then it leaves and 3 winds up on the same line.
    const state = arena(["square", "square"], () => {}, [
      [3, 3],
      [8, 0],
    ]);
    play(state, WINDUP + 1, MELEE_PARRY);
    put(state, 2, 7, 6);
    put(state, 3, 3, 3, "right");
    const events = play(state, 20, { 10: tap(3), 18: tap(1) });
    expect(of(events, "riposte")).toEqual([]);
    expect(of(events, "perfectParry")).toMatchObject([{ from: { id: 3 } }]);
  });

  test("a newer opportunity replaces the older (B-50)", () => {
    const state = arena(["square", "square"], () => {}, [
      [3, 3],
      [8, 0],
    ]);
    play(state, WINDUP + 1, MELEE_PARRY);
    put(state, 2, 7, 6);
    put(state, 3, 3, 3, "right");
    // A second Parry needs a live press, which would be the Riposte on 2:
    // 2 is gone, so that press discards it and parries 3.
    play(state, 20, { 10: tap(3), 18: tap(1) });
    expect(triangle(state).kit.opportunity).toMatchObject({
      kind: "melee",
      target: 3,
      expiresTick: 19 + WINDOW,
    });
  });

  test("a guard facing the Riposte blocks it (B-17f)", () => {
    // Two triangles, the other's wind-up 250 ms, and its guard blocks melee.
    const state = arena(["triangle"], (p) => {
      p.dna.triangle.windupMs = 250;
      p.kits.guard.blocksMelee = 1;
    });
    play(state, 6, { 0: tap(2), 4: tap(1) });
    expect(triangle(state).kit.opportunity).toMatchObject({ target: 2 });
    const events = play(state, 15, {
      6: [intent(2, true), { type: "attackOnce", id: 2 }],
      12: tap(1),
    });
    expect(of(events, "riposte")).toHaveLength(1);
    expect(of(events, "blocked")).toMatchObject([
      { participant: { id: 2 }, from: { id: 1 } },
    ]);
    expect(of(events, "hit")).toEqual([]);
    // Blocked is spent all the same (B-21): the next press is a plain tap.
    expect(triangle(state).kit.opportunity).toBeNull();
    const after = play(state, 30, { 28: tap(1) });
    expect(of(after, "riposte")).toEqual([]);
    expect(of(after, "windup")).toMatchObject([{ participant: { id: 1 } }]);
  });

  test("a newer melee Parry discards the held shot (B-28, B-50)", () => {
    // The circle's shot reaches the triangle at 8, the square's blow at 9:
    // a press at 7 takes the shot, one at 8 the blow.
    const state = arena(["circle", "square"], () => {}, [
      [0, 3],
      [3, 3],
    ]);
    play(state, 5, { 0: tap(3), 4: tap(2) });
    expect(projectileImpact(state, state.projectiles[0]!, 31)).toBe(8);
    const events = play(state, 10, { 7: tap(1), 8: tap(1) });
    expect(of(events, "captured")).toMatchObject([{ tick: 8 }]);
    expect(of(events, "perfectParry")).toMatchObject([
      { tick: 8 },
      { tick: 9, from: { id: 3 } },
    ]);
    expect(triangle(state).kit.opportunity).toMatchObject({
      kind: "melee",
      target: 3,
    });
    const after = play(state, 30, { 10: tap(1) });
    expect(of(after, "riposte")).toMatchObject([{ kind: "melee" }]);
    expect(state.projectiles).toEqual([]);
  });

  test("the view drops the slot on the step that ends its window", () => {
    const state = arena(["square"]);
    play(state, WINDUP + WINDOW - 1, MELEE_PARRY);
    expect(battleView(state).participants[0]!.kit.opportunity).toMatchObject({
      kind: "melee",
      target: 2,
    });
    play(state, WINDUP + WINDOW);
    // Still in the state until the next tick's start, but no press takes it.
    expect(triangle(state).kit.opportunity).not.toBeNull();
    expect(battleView(state).participants[0]!.kit.opportunity).toBeNull();
  });

  test("the Riposte press fires no basic attack; held, it guards", () => {
    const state = arena(["square"]);
    play(state, WINDUP + 1, MELEE_PARRY);
    const events = play(state, 40, {
      11: [intent(1, true), { type: "attackOnce", id: 1 }],
      16: [intent(1, false)],
    });
    expect(of(events, "riposte")).toHaveLength(1);
    expect(of(events, "guard")[0]).toMatchObject({ up: true });
    expect(of(events, "windup")).toEqual([]);
  });

  test("with the switch off, a Parry opens nothing", () => {
    const state = arena(["square"], (p) => {
      p.kits.riposte.enabled = 0;
    });
    play(state, WINDUP + 1, MELEE_PARRY);
    expect(triangle(state).kit.opportunity).toBeNull();
  });

  test("restore and replay with an opportunity open give the same", () => {
    const a = arena(["square"]);
    play(a, WINDUP + 1, MELEE_PARRY);
    const b = restoreBattle(serializeBattle(a));
    const script = { 11: tap(1) };
    play(a, 20, script);
    play(b, 20, script);
    expect(serializeBattle(b)).toBe(serializeBattle(a));
  });

  test("the target dead before the press: discarded, a normal press (B-22)", () => {
    // A circle stays on the far side so the battle does not end with the square.
    const state = arena(["square", "circle"], () => {}, [
      [3, 3],
      [0, 3],
    ]);
    play(state, WINDUP + 1, MELEE_PARRY);
    expect(triangle(state).kit.opportunity).toMatchObject({ target: 2 });
    // Death takes the square out of the arena (applyHits, stage 6).
    state.participants = state.participants.filter((p) => p.id !== 2);
    const events = play(state, 12, { 10: tap(1) });
    expect(of(events, "riposte")).toEqual([]);
    expect(triangle(state).kit.opportunity).toBeNull();
  });

  test("a returned shot into a raised guard with reflectPermille 0 is blocked (B-29a)", () => {
    const { state, impact } = captured((p) => {
      p.kits.guard.reflectPermille = 0;
    });
    put(state, 2, 0, 3, "right").kit.guard = true;
    state.participants[1]!.kit.skill = "guard";
    const events = play(state, impact + 6, { [impact + 1]: tap(1) });
    expect(of(events, "reflected")).toEqual([]);
    expect(of(events, "blocked")).toMatchObject([
      { participant: { id: 2 }, from: { id: 1 } },
    ]);
    expect(state.projectiles.every((p) => p.riposted)).toBe(true);
  });

  test("a capture replacing a pending melee opportunity: only one slot, the capture wins (B-28, B-50)", () => {
    // First, open a melee opportunity by parrying a square's wind-up blow
    const state = arena(["square", "circle"], () => {}, [
      [3, 3],
      [0, 3],
    ]);
    play(state, WINDUP + 1, MELEE_PARRY);
    expect(triangle(state).kit.opportunity).toMatchObject({
      kind: "melee",
      target: 2,
    });
    // Move the square away so the melee opportunity becomes invalid
    put(state, 2, 7, 6);
    // Now the circle (id 3) fires a projectile at tick 10
    play(state, 11, { 10: tap(3) });
    expect(state.projectiles.length).toBe(1);
    const circleImpact = projectileImpact(
      state,
      state.projectiles[0]!,
      triangle(state).cell,
    )!;
    // Triangle presses at circleImpact - 1 to capture the circle's shot
    // The melee target is now out of reach, so the press falls through to Parry
    play(state, circleImpact + 1, { [circleImpact - 1]: tap(1) });
    // The capture should have replaced the melee opportunity
    expect(triangle(state).kit.opportunity).toMatchObject({
      kind: "projectile",
    });
    expect(triangle(state).kit.opportunity).not.toMatchObject({ target: 2 });
  });

  test("serialize/restore mid-capture then stepping gives the same hash (B-23, B-27)", () => {
    const { state, impact } = captured();
    // state now has a captured shot in the opportunity slot
    const serialized = serializeBattle(state);
    const restored = restoreBattle(serialized);
    // Step both forward the same amount
    play(state, impact + 10);
    play(restored, impact + 10);
    expect(serializeBattle(restored)).toBe(serializeBattle(state));
  });

  test("damage multipliers are floored on odd values (B-26)", () => {
    // Base damage 25, projectileDamagePermille 2500 -> floor(25 * 2500 / 1000) = floor(62.5) = 62
    const { state, impact } = captured((p) => {
      p.dna.circle.damage = 25;
      p.kits.riposte.projectileDamagePermille = 2500;
    });
    const events = play(state, impact + 2, { [impact + 1]: tap(1) });
    expect(of(events, "riposte")).toHaveLength(1);
    const proj = state.projectiles[0]!;
    expect(proj.damage).toBe(62); // floor(25 * 2500 / 1000) = 62
  });
});

/**
 * The circle (2) at (0, 3) taps at 0; the triangle presses on the tick before
 * the predicted impact. Returns the state after that tick.
 */
function captured(edit: Edit = () => {}, others: Dna[] = ["circle"]) {
  const placed: [number, number][] = [
    [0, 3],
    [8, 0],
  ];
  const state = arena(others, edit, placed);
  play(state, 1, { 0: tap(2) });
  const impact = projectileImpact(
    state,
    state.projectiles[0]!,
    triangle(state).cell,
  )!;
  const events = play(state, impact + 1, { [impact - 1]: tap(1) });
  return { state, events, impact };
}

describe("the projectile Riposte (B-23..B-29a)", () => {
  test("a projectile Parry captures the shot (B-23, B-27)", () => {
    const { state, events, impact } = captured();
    expect(of(events, "captured")).toMatchObject([
      { participant: { id: 1 }, from: { id: 2 }, cell: triangle(state).cell },
    ]);
    expect(state.projectiles).toEqual([]);
    expect(triangle(state).kit.opportunity).toEqual({
      kind: "projectile",
      shot: {
        owner: 2,
        side: 1,
        damage: 24,
        cellsPerSecond: 12,
        range: 6,
        dir: "right",
      },
      expiresTick: impact + WINDOW,
    });
    expect(battleView(state).participants[0]!.kit.opportunity).toEqual({
      kind: "projectile",
      dir: "left",
      damage: 48,
      expiresTick: impact + WINDOW,
    });
    expect(triangle(state).hp).toBe(triangle(state).maxHp);
  });

  test("a press sends it back the way it came, twice as strong", () => {
    const { state, impact } = captured();
    const cell = triangle(state).cell;
    const before = state.nextId;
    const events = play(state, impact + 2, { [impact + 1]: tap(1) });
    expect(of(events, "riposte")).toMatchObject([
      { kind: "projectile", dir: "left" },
    ]);
    expect(state.projectiles).toMatchObject([
      {
        id: before,
        owner: 1,
        side: 0,
        dir: "left",
        damage: 48,
        cellsPerSecond: 24,
        range: 12,
        fan: false,
        riposted: true,
      },
    ]);
    expect(triangle(state).facing).toBe("left");
    // Born on the triangle's cell, then moved this tick at 24 cells/s.
    expect(state.projectiles[0]!.cell).toBeLessThan(cell);
    const rest = play(state, impact + 20);
    expect(of(rest, "hit")).toMatchObject([
      { by: { id: 1 }, target: { id: 2 }, damage: 48 },
    ]);
    expect(of(rest, "attacked")).toEqual([]);
  });

  test("it comes from where the triangle stands now; the source off it is missed", () => {
    const { state, impact } = captured();
    put(state, 1, 4, 4, "up");
    const events = play(state, impact + 20, { [impact + 1]: tap(1) });
    expect(of(events, "hit")).toEqual([]);
    expect(of(events, "missed")).toMatchObject([{ by: { id: 1 } }]);
  });

  test("the window: o + 19 ripostes, o + 20 discards the shot", () => {
    for (const [after, riposted] of [
      [WINDOW - 1, 1],
      [WINDOW, 0],
    ] as const) {
      const { state, impact } = captured();
      const events = play(state, impact + after + 1, {
        [impact + after]: tap(1),
      });
      expect(of(events, "riposte")).toHaveLength(riposted);
      expect(triangle(state).kit.opportunity).toBeNull();
    }
  });

  test("a Riposte comes before a Parry threat of the same press (B-45)", () => {
    const { state, impact } = captured(() => {}, ["circle", "square"]);
    put(state, 3, 3, 3, "right");
    const events = play(state, impact + 3, {
      [impact + 1]: tap(3),
      [impact + 2]: tap(1),
    });
    expect(of(events, "riposte")).toHaveLength(1);
    expect(triangle(state).kit.attempts).toEqual([]);
  });

  test("another triangle cannot capture it (B-29a)", () => {
    const { state, impact } = captured(() => {}, ["circle", "triangle"]);
    put(state, 3, 1, 3, "right");
    play(state, impact + 2, { [impact + 1]: tap(1) });
    // Returned leftwards, towards the other triangle, which faces it.
    expect(state.projectiles).toHaveLength(1);
    expect(parryThreats(state, state.participants[2]!)).toEqual([]);
  });

  test("a guard reflects it as any basic shot (B-29a)", () => {
    const { state, impact } = captured();
    put(state, 2, 0, 3, "right").kit.guard = true;
    state.participants[1]!.kit.skill = "guard";
    const events = play(state, impact + 6, { [impact + 1]: tap(1) });
    expect(of(events, "reflected")).toMatchObject([
      { participant: { id: 2 }, from: { id: 1 }, dir: "right" },
    ]);
    expect(state.projectiles.every((p) => p.riposted)).toBe(true);
  });
});
