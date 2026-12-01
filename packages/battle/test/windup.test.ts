// The melee wind-up (arcane duelist spec section 5.2, B-6..B-10), on text
// arenas: the blow is fixed at its start and lands at its impact tick.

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

/** 450 ms at 20 ticks per second: the square's experiment value (spec §6). */
const SQUARE_WINDUP = 9;

/**
 * The square (1) at (3, 3) facing the circle (2) next to it, both human,
 * the square's wind-up at 450 ms.
 */
function duel(edit: Edit = () => {}): BattleState {
  const params = paramsWith((p) => {
    p.dna.square.windupMs = 450;
    edit(p);
  });
  const setup = setupOf(FIELD, [[member("square")], [member("circle")]]);
  const state = humans(createBattle(setup, params));
  put(state, 1, 3, 3, "right");
  put(state, 2, 4, 3, "left");
  return state;
}

const square = (state: BattleState): Participant => state.participants[0]!;
const circle = (state: BattleState): Participant => state.participants[1]!;
const tap = { type: "attackOnce", id: 1 };
const space = (down: boolean) => ({
  type: "intent",
  id: 1,
  move: null,
  attack: down,
});
const walk = (id: number, move: string | null) => ({
  type: "intent",
  id,
  move,
  attack: false,
});

/** The ticks of the events of `type`. */
const ticksOf = (events: BattleEvent[], type: BattleEvent["type"]) =>
  events.filter((e) => e.type === type).map((e) => e.tick);

describe("the start and the impact (B-6, B-7, B-9)", () => {
  test("windupMs 0 is today's instant blow", () => {
    const state = duel((p) => (p.dna.square.windupMs = 0));
    const events = run(state, 1, [tap]);
    expect(ticksOf(events, "windup")).toEqual([]);
    expect(ticksOf(events, "hit")).toEqual([0]);
    expect(square(state).kit.windup).toBeNull();
  });

  test("the blow lands exactly at S + windupTicks", () => {
    const state = duel();
    const start = run(state, 1, [tap]);
    expect(start.find((e) => e.type === "windup")).toMatchObject({
      participant: { id: 1 },
      dir: "right",
      impactTick: SQUARE_WINDUP,
    });
    expect(square(state).kit.windup).toMatchObject({
      dir: "right",
      impactTick: SQUARE_WINDUP,
      damage: 30,
    });
    const events = run(state, SQUARE_WINDUP);
    expect(ticksOf(events, "hit")).toEqual([SQUARE_WINDUP]);
    const landed = events.find((e) => e.type === "attacked");
    expect(landed).toMatchObject({
      tick: SQUARE_WINDUP,
      dir: "right",
      windup: expect.any(Number),
    });
    expect(circle(state).hp).toBe(120 - 30);
    expect(square(state).kit.windup).toBeNull();
  });

  test("the wind-up takes its id from nextId", () => {
    const state = duel();
    const next = state.nextId;
    const events = run(state, 1, [tap]);
    expect(events.find((e) => e.type === "windup")).toMatchObject({ id: next });
    expect(state.nextId).toBe(next + 1);
    const landed = run(state, SQUARE_WINDUP).find((e) => e.type === "attacked");
    expect(landed).toMatchObject({ windup: next });
  });

  test("the cooldown is counted from the start", () => {
    // 1 000 ms: one attack every 20 ticks, held Space with the skill off.
    const state = duel();
    const events = run(state, 50, [space(true)]);
    expect(ticksOf(events, "windup")).toEqual([0, 20, 40]);
    expect(ticksOf(events, "hit")).toEqual([9, 29, 49]);
  });

  test("no other attack goes out while winding up", () => {
    // A cooldown shorter than the wind-up: the next one waits for the impact.
    const state = duel((p) => (p.dna.square.cooldownMs = 300));
    const events = run(state, 20, [space(true)]);
    expect(ticksOf(events, "windup")).toEqual([0, 9, 18]);
    expect(ticksOf(events, "hit")).toEqual([9, 18]);
  });

  test("a target that walks out before the impact is missed", () => {
    const state = duel();
    run(state, 1, [tap, walk(2, "up")]);
    const events = run(state, SQUARE_WINDUP);
    expect(ticksOf(events, "attacked")).toEqual([SQUARE_WINDUP]);
    expect(ticksOf(events, "hit")).toEqual([]);
    expect(circle(state).hp).toBe(120);
  });

  test("a target that walks in before the impact is hit", () => {
    const state = duel();
    put(state, 2, 5, 3, "left");
    run(state, 1, [tap, walk(2, "left")]);
    const events = run(state, SQUARE_WINDUP, [walk(2, null)]);
    expect(ticksOf(events, "hit")).toEqual([SQUARE_WINDUP]);
    expect(circle(state).hp).toBe(120 - 30);
  });

  test("a target that dodges on the impact tick is missed", () => {
    const state = duel((p) => (p.kits.dodge.enabled = 1));
    run(state, SQUARE_WINDUP, [tap]);
    const events = run(state, 1, [{ type: "dodge", id: 2, dir: "up" }]);
    expect(ticksOf(events, "dodge")).toEqual([SQUARE_WINDUP]);
    expect(ticksOf(events, "attacked")).toEqual([SQUARE_WINDUP]);
    expect(ticksOf(events, "hit")).toEqual([]);
  });
});

describe("the square's strikes wind up with their bar (B-7, B-10a)", () => {
  /** Holds Space `held` ticks and lets go: the events up to the impact. */
  function strike(windupMs: number, held: number): BattleEvent[] {
    const state = duel((p) => {
      p.kits.strike.enabled = 1;
      p.dna.square.windupMs = windupMs;
    });
    const events = run(state, held, [space(true), tap]);
    events.push(...stepBattle(state, [space(false)]));
    events.push(...run(state, SQUARE_WINDUP + 1));
    return events;
  }

  /** What the blow did: its damage and stun, and when. */
  const landed = (events: BattleEvent[]) =>
    events
      .filter((e) => e.type === "hit" || e.type === "stunned")
      .map((e) =>
        e.type === "hit"
          ? { tick: e.tick, damage: e.damage }
          : { tick: e.tick, stun: e.type === "stunned" ? e.ticks : 0 },
      );

  test.each([
    ["a tap", 1],
    ["half a bar", 11],
    ["a full bar", 21],
  ])("%s carries the instant blow's damage and stun", (_, held) => {
    const instant = landed(strike(0, held));
    const wound = landed(strike(450, held));
    expect(instant.length).toBeGreaterThan(0);
    expect(wound).toEqual(
      instant.map((e) => ({ ...e, tick: e.tick + SQUARE_WINDUP })),
    );
  });

  test("the strike event goes out with the wind-up, at the release", () => {
    const events = strike(450, 21);
    expect(ticksOf(events, "strike")).toEqual(ticksOf(events, "windup"));
  });

  test("a strike that breaks the guard breaks it at the impact", () => {
    const params = paramsWith((p) => {
      p.kits.strike.enabled = 1;
      p.kits.guard.enabled = 1;
      p.dna.square.windupMs = 450;
    });
    const setup = setupOf(FIELD, [[member("square")], [member("triangle")]]);
    const state = humans(createBattle(setup, params));
    put(state, 1, 3, 3, "right");
    put(state, 2, 4, 3, "left");
    const guard = { type: "intent", id: 2, move: null, attack: true };
    // The triangle holds its guard up (past the tap window) the whole time.
    run(state, 11, [space(true), tap, guard]);
    expect(state.participants[1]!.kit.guard).toBe(true);
    stepBattle(state, [space(false)]);
    expect(square(state).kit.windup?.breakGuard).toBe(true);
    const events = run(state, SQUARE_WINDUP);
    expect(ticksOf(events, "guardBroken")).toEqual([11 + SQUARE_WINDUP]);
  });

  test("the charge's collision strike stays instant", () => {
    const state = duel((p) => (p.kits.strike.enabled = 1));
    put(state, 1, 2, 3, "right");
    const charge = { type: "intent", id: 1, move: "right", attack: true };
    const events: BattleEvent[] = [];
    while (!events.some((e) => e.type === "collision")) {
      events.push(...stepBattle(state, [charge]));
      expect(state.tick).toBeLessThan(40);
    }
    const tick = state.tick - 1;
    expect(ticksOf(events, "hit")).toEqual([tick]);
    expect(ticksOf(events, "windup")).toEqual([]);
  });
});
