// Spamming Space (checkpoint AD1's possible input issue, "sometimes did not
// attack"; AD2's C1). A press and a release stay separate events even inside
// one 50 ms tick (arcane duelist spec R19): no input is lost, and the anti-spam
// rules hold, one Parry attempt per threat, a repeated press none.

import { describe, expect, test } from "vitest";
import type { BattleEvent } from "../src/events.ts";
import { createBattle } from "../src/setup.ts";
import type { BattleState } from "../src/state.ts";
import { stepBattle } from "../src/step.ts";
import { FIELD, humans, member, paramsWith, put, setupOf } from "./helpers.ts";

/** 800 ms: the triangle's attack cooldown, in ticks. */
const COOLDOWN = 16;
const TICKS = 160;

/** The guard on and the triangle melee; the square far, doing nothing. */
function alone(): BattleState {
  const params = paramsWith((p) => {
    p.kits.guard.enabled = 1;
    p.dna.triangle.projectileCellsPerSecond = 0;
    p.dna.triangle.range = 1;
  });
  const setup = setupOf(FIELD, [[member("triangle")], [member("square")]]);
  const state = humans(createBattle(setup, params));
  put(state, 1, 4, 3, "left");
  // Off the exit ring: an escape would end the battle.
  put(state, 2, 7, 1, "left");
  return state;
}

const down = [
  { type: "attackOnce", id: 1 },
  { type: "intent", id: 1, move: null, attack: true },
];
const up = [{ type: "intent", id: 1, move: null, attack: false }];

function spam(commands: (tick: number) => unknown[]): number[] {
  const state = alone();
  const events: BattleEvent[] = [];
  while (state.tick < TICKS) {
    events.push(...stepBattle(state, commands(state.tick)));
  }
  return events.filter((e) => e.type === "attacked").map((e) => e.tick);
}

describe("spamming Space (AD1)", () => {
  test.each([2, 4, 6])(
    "taps %i ticks apart, each release seen: no attack is lost",
    (period) => {
      const attacks = spam((tick) => {
        if (tick % period === 0) return down;
        return tick % period === period / 2 ? up : [];
      });
      // One per cooldown, late by at most the Space-down half of a period
      // (a waiting tap is cleared by the next press, and armed again by its
      // release).
      expect(attacks.length).toBeGreaterThanOrEqual(
        Math.floor(TICKS / (COOLDOWN + period)),
      );
      attacks.slice(1).forEach((tick, i) => {
        expect(tick - attacks[i]!).toBeLessThanOrEqual(COOLDOWN + period);
      });
    },
  );

  test.each([2, 4])(
    "a release and the next press inside one tick both count (R19), %i ticks apart",
    (period) => {
      // Space down from tick 0, then every period: up and down again in the
      // same tick's commands. The release's tap goes out; the new press
      // holds again.
      const attacks = spam((tick) => {
        if (tick === 0) return down;
        return tick % period === 0 ? [...up, ...down] : [];
      });
      expect(attacks.length).toBeGreaterThanOrEqual(
        Math.floor(TICKS / (COOLDOWN + period)),
      );
      attacks.slice(1).forEach((tick, i) => {
        expect(tick - attacks[i]!).toBeLessThanOrEqual(COOLDOWN + period);
      });
    },
  );

  test("down, up and down again in one tick: still one attack", () => {
    // Space held; at tick 6 the page sends up, down, up: the old hold's tap
    // and the new press's tap are one attack on that tick.
    const attacks = spam((tick) => {
      if (tick === 0) return down;
      return tick === 6 ? [...up, ...down, ...up] : [];
    });
    expect(attacks).toEqual([6]);
  });
});

/** 450 ms: the square's wind-up, in ticks. */
const WINDUP = 9;

/**
 * The triangle (1) at (4, 3) facing the square (2) at (3, 3), the Parry on
 * (window 4 ticks) and the square winding up 450 ms; the square taps at
 * tick 0, so its blow lands at tick 9.
 */
function duel(): BattleState {
  const params = paramsWith((p) => {
    p.kits.guard.enabled = 1;
    p.kits.parry.enabled = 1;
    p.dna.square.windupMs = 450;
    p.dna.triangle.projectileCellsPerSecond = 0;
    p.dna.triangle.range = 1;
  });
  const setup = setupOf(FIELD, [[member("triangle")], [member("square")]]);
  const state = humans(createBattle(setup, params));
  put(state, 1, 4, 3, "left");
  put(state, 2, 3, 3, "right");
  return state;
}

function play(script: Record<number, unknown[]>): {
  state: BattleState;
  events: BattleEvent[];
} {
  const state = duel();
  const events: BattleEvent[] = [];
  while (state.tick < WINDUP + 2) {
    events.push(...stepBattle(state, script[state.tick] ?? []));
  }
  return { state, events };
}

const square = [
  { type: "attackOnce", id: 2 },
  { type: "intent", id: 2, move: null, attack: true },
  { type: "intent", id: 2, move: null, attack: false },
];
const of = (events: BattleEvent[], type: BattleEvent["type"]) =>
  events.filter((e) => e.type === type);

describe("a press after a release in one tick and the Parry (R19)", () => {
  test("the new press makes its attempt: the blow is parried", () => {
    // Space held from tick 0, before the threat exists (no attempt); at tick
    // 7, two ticks before the impact, up and down again in one tick.
    const { state, events } = play({
      0: [...square, ...down],
      [WINDUP - 2]: [...up, ...down],
    });
    expect(of(events, "parried")).toMatchObject([
      { tick: WINDUP, participant: { id: 1 } },
    ]);
    expect(of(events, "parryBurned")).toEqual([]);
    // The released hold went out as the guard's release does: a blow.
    expect(of(events, "hit")).toMatchObject([
      { tick: WINDUP - 2, by: { id: 1 }, target: { id: 2 } },
    ]);
    expect(state.participants[0]!.hp).toBe(state.participants[0]!.maxHp);
  });

  test("one attempt per threat: spamming after a burned press parries nothing", () => {
    // The first press burns the threat (too early); every tick after it, up
    // and down again: no new attempt against the same blow.
    const script: Record<number, unknown[]> = { 0: square, 1: down };
    for (let tick = 2; tick <= WINDUP; tick++) script[tick] = [...up, ...down];
    const { state, events } = play(script);
    expect(of(events, "parryBurned")).toMatchObject([{ tick: 1 }]);
    expect(of(events, "parried")).toEqual([]);
    expect(of(events, "perfectParry")).toEqual([]);
    expect(
      of(events, "hit").filter((e) => e.type === "hit" && e.target.id === 1),
    ).toMatchObject([{ tick: WINDUP }]);
    expect(state.participants[0]!.kit.attempts).toEqual([]);
  });
});
