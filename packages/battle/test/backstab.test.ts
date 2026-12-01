// The global backstab (arcane duelist spec section 5.7, B-39..B-43; R13), on
// text arenas: a hit travelling the way its target faces in stage 6 deals
// `backstab.damagePermille`, once, as the last multiplier.

import { describe, expect, test } from "vitest";
import type { Dir } from "../src/arena.ts";
import type { BattleEvent } from "../src/events.ts";
import type { Dna } from "../src/params.ts";
import { createBattle } from "../src/setup.ts";
import type { BattleState, Participant } from "../src/state.ts";
import { stepBattle } from "../src/step.ts";
import { FIELD, humans, member, paramsWith, put, setupOf } from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

const on: Edit = (p) => {
  p.backstab.enabled = 1;
};

/**
 * The attacker (1, `dna`) at (3, 3) facing right; the target (2, `target`) at
 * (4, 3) facing `facing`. Everyone human.
 */
function duel(
  dna: Dna,
  target: Dna,
  facing: Dir,
  edit: Edit = () => {},
): BattleState {
  const params = paramsWith((p) => {
    on(p);
    edit(p);
  });
  const setup = setupOf(FIELD, [[member(dna)], [member(target)]]);
  const state = humans(createBattle(setup, params));
  put(state, 1, 3, 3, "right");
  put(state, 2, 4, 3, facing);
  return state;
}

const byId = (state: BattleState, id: number): Participant =>
  state.participants.find((p) => p.id === id)!;
const tap = (id: number) => [
  { type: "intent", id, move: null, attack: true },
  { type: "attackOnce", id },
  { type: "intent", id, move: null, attack: false },
];
const face = (id: number, dir: Dir) => ({ type: "face", id, dir });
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

/** The damage of each `hit` on participant 2. */
const dealt = (events: BattleEvent[]) =>
  of(events, "hit")
    .filter((e) => e.target.id === 2)
    .map((e) => e.damage);

const SIDES: [string, Dir, number][] = [
  ["front", "left", 1],
  ["side", "up", 1],
  ["rear", "right", 2],
];

describe("every DNA's melee blow (B-39, B-40)", () => {
  // The circle's shot comes from the cell in front: a melee DNA's blow lands
  // at once, the triangle's by its melee basic.
  const melee: Edit = (p) => {
    p.dna.triangle.projectileCellsPerSecond = 0;
    p.dna.triangle.range = 1;
  };
  test.each(
    (["square", "triangle"] as const).flatMap((dna) =>
      SIDES.map(([side, facing, times]) => [dna, side, facing, times] as const),
    ),
  )("%s, %s: ×%i", (dna, _, facing, times) => {
    const state = duel(dna, "square", facing, melee);
    const events = play(state, 1, { 0: tap(1) });
    const base = dna === "square" ? 30 : 20;
    expect(dealt(events)).toEqual([base * times]);
    expect(of(events, "hit")[0]!.backstab).toBe(times === 2 ? true : undefined);
  });

  test("with the switch off, a hit from behind deals its damage", () => {
    const state = duel("square", "square", "right", (p) => {
      p.backstab.enabled = 0;
    });
    const events = play(state, 1, { 0: tap(1) });
    expect(dealt(events)).toEqual([30]);
    expect(of(events, "hit")[0]).not.toHaveProperty("backstab");
  });
});

describe("the facing that counts is the target's in stage 6 (B-41)", () => {
  test("a wound-up blow on a target that turned away during it", () => {
    const state = duel("square", "circle", "left", (p) => {
      p.dna.square.windupMs = 450;
    });
    // The circle turns its back on tick 5; the blow lands at 9.
    const events = play(state, 10, { 0: tap(1), 5: [face(2, "right")] });
    expect(dealt(events)).toEqual([60]);
  });

  test("a target that turns away in the hit's own tick (stage 3)", () => {
    const state = duel("square", "circle", "left");
    const away = { type: "intent", id: 2, move: "right", attack: false };
    const events = play(state, 1, { 0: [...tap(1), away] });
    expect(dealt(events)).toEqual([60]);
  });

  test("a target facing the blow at the impact, after showing its back", () => {
    const state = duel("square", "circle", "right", (p) => {
      p.dna.square.windupMs = 450;
    });
    const events = play(state, 10, { 0: tap(1), 5: [face(2, "left")] });
    expect(dealt(events)).toEqual([30]);
  });
});

describe("shots and lanes (B-40)", () => {
  /** The circle (1) at (1, 3) shooting right at the target 3 cells away. */
  function shot(facing: Dir, edit: Edit = () => {}): BattleEvent[] {
    const state = duel("circle", "square", facing, edit);
    put(state, 1, 1, 3, "right");
    return play(state, 12, { 0: tap(1) });
  }

  test.each(SIDES)("a basic shot, %s: ×%i", (_, facing, times) => {
    expect(dealt(shot(facing))).toEqual([24 * times]);
  });

  test("a fan lane into a back", () => {
    const state = duel("circle", "square", "right", (p) => {
      p.kits.fan.enabled = 1;
    });
    put(state, 1, 1, 3, "right");
    // A hold past the tap: the fan, its middle lane on the square's row.
    const hold = { type: "intent", id: 1, move: null, attack: true };
    play(state, 10, { 0: [hold, { type: "attackOnce", id: 1 }] });
    const events = play(state, 25, {
      10: [{ ...hold, attack: false }],
    });
    expect(of(events, "fan")).toHaveLength(1);
    expect(dealt(events)).toEqual([48]);
  });

  test("a shot a guard reflected, into its shooter's back: 24 → 48", () => {
    // The triangle (2) guards facing the circle (1); the circle turns away.
    const state = duel("circle", "triangle", "left", (p) => {
      p.kits.guard.enabled = 1;
    });
    put(state, 1, 1, 3, "right");
    const guard = byId(state, 2);
    guard.kit.guard = true;
    guard.kit.pressed = 10;
    guard.kit.held = 5;
    guard.intent.attack = true;
    const events = play(state, 20, { 0: tap(1), 2: [face(1, "left")] });
    expect(of(events, "reflected")).toHaveLength(1);
    const back = of(events, "hit").filter((e) => e.target.id === 1);
    expect(back).toMatchObject([{ damage: 48, backstab: true }]);
  });
});

describe("combined damage, exact (B-42, R13)", () => {
  test("a full collision strike from behind: 30 → 60 → 120", () => {
    const state = duel("square", "triangle", "right", (p) => {
      p.kits.strike.enabled = 1;
    });
    put(state, 1, 0, 3, "right");
    // The bar fills in 20 ticks standing; then the charge into the back.
    const hold = { type: "intent", id: 1, move: null, attack: true };
    play(state, 20, { 0: [hold, { type: "attackOnce", id: 1 }] });
    const charge = { ...hold, move: "right" };
    const events: BattleEvent[] = [];
    while (of(events, "collision").length === 0) {
      events.push(...stepBattle(state, state.tick === 20 ? [charge] : []));
      expect(state.tick).toBeLessThan(60);
    }
    expect(of(events, "strike")).toMatchObject([{ chargePermille: 1000 }]);
    expect(of(events, "hit")).toMatchObject([
      { target: { id: 2 }, damage: 120, backstab: true },
    ]);
  });

  test("a melee Riposte from behind: 20 → 50 → 100", () => {
    // The triangle (1) parries the square's (2) blow, the square turns away,
    // and the Riposte strikes its back.
    const state = duel("triangle", "square", "left", (p) => {
      p.kits.guard.enabled = 1;
      p.kits.parry.enabled = 1;
      p.kits.riposte.enabled = 1;
      p.dna.square.windupMs = 450;
      p.dna.triangle.projectileCellsPerSecond = 0;
      p.dna.triangle.range = 1;
    });
    const events = play(state, 12, {
      0: tap(2),
      8: tap(1),
      10: [face(2, "right")],
      11: tap(1),
    });
    // A press at T − 1: a Perfect Parry.
    expect(of(events, "perfectParry")).toHaveLength(1);
    expect(of(events, "riposte")).toHaveLength(1);
    expect(of(events, "hit")).toMatchObject([
      { target: { id: 2 }, damage: 100, backstab: true },
    ]);
  });

  test("a captured shot returned into a back: 24 → 48 → 96", () => {
    // The circle (2) at (7, 3) shoots left at the triangle (1); the triangle
    // parries, the circle turns away, the shot goes back into its back.
    const state = duel("triangle", "circle", "left", (p) => {
      p.kits.guard.enabled = 1;
      p.kits.parry.enabled = 1;
      p.kits.riposte.enabled = 1;
      p.dna.triangle.projectileCellsPerSecond = 0;
      p.dna.triangle.range = 1;
    });
    put(state, 2, 7, 3, "left");
    const events: BattleEvent[] = [];
    events.push(...stepBattle(state, tap(2)));
    // The shot is born on (6, 3) at 12 cells/s: in the triangle's window
    // within a few ticks. Press each tick until the Parry lands.
    while (of(events, "captured").length === 0) {
      events.push(...stepBattle(state, tap(1)));
      expect(state.tick).toBeLessThan(10);
    }
    events.push(...stepBattle(state, [face(2, "right")]));
    events.push(...play(state, state.tick + 10, { [state.tick]: tap(1) }));
    expect(of(events, "riposte")).toMatchObject([{ kind: "projectile" }]);
    expect(of(events, "hit")).toMatchObject([
      { target: { id: 2 }, damage: 96, backstab: true },
    ]);
  });
});
