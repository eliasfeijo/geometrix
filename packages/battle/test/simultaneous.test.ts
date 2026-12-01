// Simultaneous impacts (arcane duelist spec R24) and the Riposte's priority
// (R21): every impact of a tick is determined before any is applied, so the
// participants' ids never decide which blow lands. A Parry or a Riposte
// cancels only the triangle's own wind-up landing after this tick.

import { describe, expect, test } from "vitest";
import type { BattleEvent } from "../src/events.ts";
import type { Dna } from "../src/params.ts";
import { createBattle } from "../src/setup.ts";
import type { BattleState, Participant } from "../src/state.ts";
import { stepBattle } from "../src/step.ts";
import { FIELD, humans, member, paramsWith, put, setupOf } from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

/** 450 ms at 20 ticks per second: both wind-ups here, unless edited. */
const WINDUP = 9;

/**
 * A triangle (melee basic, guard, Parry and Riposte on) facing a square, both
 * winding up 450 ms, side by side on row 3: the triangle on (4, 3) facing
 * left, the square on (3, 3) facing right. With `triangleFirst` the triangle
 * has id 1, else the square does.
 */
function duel(
  triangleFirst: boolean,
  edit: Edit = () => {},
  hp: Partial<Record<Dna, number>> = {},
): BattleState {
  const params = paramsWith((p) => {
    p.kits.guard.enabled = 1;
    p.kits.parry.enabled = 1;
    p.kits.riposte.enabled = 1;
    p.dna.square.windupMs = 450;
    p.dna.triangle.windupMs = 450;
    p.dna.triangle.projectileCellsPerSecond = 0;
    p.dna.triangle.range = 1;
    edit(p);
  });
  const triangle = [member("triangle", { hp: hp.triangle ?? 200 })];
  const square = [member("square", { hp: hp.square ?? 200 })];
  const sides = triangleFirst ? [triangle, square] : [square, triangle];
  const state = humans(createBattle(setupOf(FIELD, sides), params));
  const [t, s] = triangleFirst ? [1, 2] : [2, 1];
  put(state, t, 4, 3, "left");
  put(state, s, 3, 3, "right");
  return state;
}

const dnaOf = (state: BattleState, dna: Dna): Participant =>
  state.participants.find((p) => p.dna === dna)!;
const idOf = (state: BattleState, dna: Dna): number => dnaOf(state, dna).id;

const intent = (id: number, attack: boolean) => ({
  type: "intent",
  id,
  move: null,
  attack,
});
const press = (id: number) => [intent(id, true), { type: "attackOnce", id }];
const tap = (id: number) => [...press(id), intent(id, false)];
const of = (events: BattleEvent[], type: BattleEvent["type"]) =>
  events.filter((e) => e.type === type);
const hitsOn = (events: BattleEvent[], id: number) =>
  events.flatMap((e) =>
    e.type === "hit" && e.target.id === id ? [{ tick: e.tick }] : [],
  );

/** Steps until `until`, with `script(state)[tick]` as each tick's commands. */
function play(
  state: BattleState,
  until: number,
  script: Record<number, unknown[]>,
): BattleEvent[] {
  const events: BattleEvent[] = [];
  while (state.tick < until) {
    events.push(...stepBattle(state, script[state.tick] ?? []));
  }
  return events;
}

describe("a Parry and the triangle's own blow on the same tick (R24)", () => {
  test.each([true, false])(
    "both land, the triangle first by id: %s",
    (triangleFirst) => {
      const state = duel(triangleFirst);
      const t = idOf(state, "triangle");
      const s = idOf(state, "square");
      // Both tap at tick 0 (no threat yet: no attempt), so both blows land
      // at 9; the triangle presses again at 7, a live attempt.
      const events = play(state, WINDUP + 2, {
        0: [...tap(t), ...tap(s)],
        [WINDUP - 2]: tap(t),
      });
      expect(of(events, "parried")).toMatchObject([
        { tick: WINDUP, participant: { id: t }, from: { id: s } },
      ]);
      expect(of(events, "windupCancelled")).toEqual([]);
      expect(hitsOn(events, s)).toEqual([{ tick: WINDUP }]);
      expect(hitsOn(events, t)).toEqual([]);
    },
  );

  test.each([true, false])(
    "a blow landing after the Parry is cancelled, the triangle first by id: %s",
    (triangleFirst) => {
      // The triangle's blow winds up 500 ms: from tick 0 it would land at
      // 10, a tick after the square's.
      const state = duel(triangleFirst, (p) => (p.dna.triangle.windupMs = 500));
      const t = idOf(state, "triangle");
      const s = idOf(state, "square");
      const events = play(state, WINDUP + 3, {
        0: [...tap(t), ...tap(s)],
        [WINDUP - 2]: tap(t),
      });
      expect(of(events, "parried")).toMatchObject([{ tick: WINDUP }]);
      expect(of(events, "windupCancelled")).toMatchObject([
        { tick: WINDUP, participant: { id: t }, reason: "parry" },
      ]);
      expect(of(events, "hit")).toEqual([]);
    },
  );
});

describe("whoever falls in a tick still lands its blow (R24)", () => {
  test.each([true, false])(
    "two wound-up blows that kill each other: both fall, the triangle first by id: %s",
    (triangleFirst) => {
      const state = duel(triangleFirst, () => {}, { triangle: 10, square: 10 });
      const t = idOf(state, "triangle");
      const s = idOf(state, "square");
      const events = play(state, WINDUP + 1, { 0: [...tap(t), ...tap(s)] });
      expect(of(events, "hit")).toHaveLength(2);
      expect(of(events, "died").map((e) => e.tick)).toEqual([WINDUP, WINDUP]);
      expect(state.participants).toEqual([]);
    },
  );

  test.each([true, false])(
    "a wind-up lands on the tick a third creep's blow kills its owner, the square first by id: %s",
    (squareFirst) => {
      // The square (10 HP) winds up on the circle; the triangle, on its
      // other side, strikes it at once on the impact tick.
      const params = paramsWith((p) => {
        p.dna.square.windupMs = 450;
        p.dna.triangle.projectileCellsPerSecond = 0;
        p.dna.triangle.range = 1;
      });
      const square = [member("square", { hp: 10 })];
      const others = [member("triangle"), member("circle")];
      const sides = squareFirst ? [square, others] : [others, square];
      const state = humans(createBattle(setupOf(FIELD, sides), params));
      const s = idOf(state, "square");
      const t = idOf(state, "triangle");
      const c = idOf(state, "circle");
      put(state, s, 3, 3, "right");
      put(state, c, 4, 3, "left");
      put(state, t, 2, 3, "right");
      const events = play(state, WINDUP + 1, {
        0: tap(s),
        [WINDUP]: tap(t),
      });
      expect(hitsOn(events, c)).toEqual([{ tick: WINDUP }]);
      expect(of(events, "died")).toMatchObject([
        { tick: WINDUP, participant: { id: s } },
      ]);
      expect(of(events, "windupCancelled")).toMatchObject([]);
    },
  );
});

describe("the Riposte before the triangle's own wind-up (R21)", () => {
  /**
   * The square's blow (tick 0) parried at 9 by a press at 7 held until 12:
   * released past the tap window, it winds the triangle's blow up at 12, to
   * land at 21, with the Riposte open until 29.
   */
  function afterTheParry(triangleFirst: boolean) {
    const state = duel(triangleFirst);
    const t = idOf(state, "triangle");
    const s = idOf(state, "square");
    const opening = {
      0: tap(s),
      [WINDUP - 2]: press(t),
      12: [intent(t, false)],
    };
    return { state, t, s, opening };
  }

  test.each([true, false])(
    "a press goes out as the Riposte and cancels the pending blow, the triangle first by id: %s",
    (triangleFirst) => {
      const { state, t, s, opening } = afterTheParry(triangleFirst);
      const events = play(state, 24, { ...opening, 14: tap(t) });
      expect(of(events, "parried")).toMatchObject([{ tick: WINDUP }]);
      expect(of(events, "windup")).toMatchObject([
        { participant: { id: s } },
        { tick: 12, participant: { id: t }, impactTick: 21 },
      ]);
      expect(of(events, "riposte")).toMatchObject([{ tick: 14 }]);
      expect(of(events, "windupCancelled")).toMatchObject([
        { tick: 14, participant: { id: t }, reason: "riposte" },
      ]);
      expect(hitsOn(events, s)).toEqual([{ tick: 14 }]);
    },
  );

  test.each([true, false])(
    "a Riposte on the pending blow's impact tick: both land, the triangle first by id: %s",
    (triangleFirst) => {
      const { state, t, s, opening } = afterTheParry(triangleFirst);
      const events = play(state, 24, { ...opening, 21: tap(t) });
      expect(of(events, "riposte")).toMatchObject([{ tick: 21 }]);
      expect(of(events, "windupCancelled")).toEqual([]);
      expect(hitsOn(events, s)).toEqual([{ tick: 21 }, { tick: 21 }]);
    },
  );
});
