// Spamming Space (checkpoint AD1's possible input issue, "sometimes did not
// attack"), reproduced before changing anything. These tests record what the
// battle does today (K's tap and hold rule), not a rule anyone chose for spam.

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

  test("a release and the next press inside one tick merge into a hold", () => {
    // Every 4 ticks: release then press again in the same tick's commands.
    // The battle samples Space once a tick, so it never sees it up.
    const attacks = spam((tick) => {
      if (tick === 0) return down;
      return tick % 4 === 0 ? [...up, ...down] : [];
    });
    expect(attacks).toEqual([]);
  });
});
