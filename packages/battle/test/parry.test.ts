// The triangle's Parry (arcane duelist spec section 5.3, B-11..B-17c; R6–R9),
// on text arenas: the press, the attempt against one threat, the windows
// ending on the impact tick, and the resolution at the impact.

import { describe, expect, test } from "vitest";
import type { Dir } from "../src/arena.ts";
import type { BattleEvent } from "../src/events.ts";
import type { Dna } from "../src/params.ts";
import { projectileImpact } from "../src/parry.ts";
import { restoreBattle, serializeBattle } from "../src/serialize.ts";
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

/** 450 ms at 20 ticks per second: the square's wind-up here. */
const WINDUP = 9;

/**
 * The guard, the Parry (window 4 ticks, Perfect 2) and the triangle's melee
 * basic on; the square winds up 450 ms.
 */
const duelist: Edit = (p) => {
  p.kits.guard.enabled = 1;
  p.kits.parry.enabled = 1;
  p.dna.square.windupMs = 450;
  p.dna.triangle.projectileCellsPerSecond = 0;
  p.dna.triangle.range = 1;
};

/**
 * The triangle (1) at (4, 3) facing left; the others from (3, 3) leftwards,
 * facing right: ids 2, 3, … Everyone human.
 */
function arena(others: Dna[], edit: Edit = () => {}): BattleState {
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
  others.forEach((_, i) => put(state, i + 2, 3 - i, 3, "right"));
  return state;
}

const triangle = (state: BattleState): Participant => state.participants[0]!;
const intent = (id: number, attack: boolean, move: Dir | null = null) => ({
  type: "intent",
  id,
  move,
  attack,
});
const press = (id: number) => [intent(id, true), { type: "attackOnce", id }];
/** A press and release within one tick (the page's quick tap). */
const tap = (id: number) => [...press(id), intent(id, false)];
const of = (events: BattleEvent[], type: BattleEvent["type"]) =>
  events.filter((e) => e.type === type);

/**
 * Steps until the state's tick is `until`, with `script[tick]` as each
 * tick's commands. Returns every event.
 */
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

/** The square (2) taps at tick 0: its blow lands at tick 9. */
function parryAt(tick: number, edit: Edit = () => {}) {
  const state = arena(["square"], edit);
  const events = play(state, WINDUP + 2, { 0: tap(2), [tick]: tap(1) });
  return { state, events };
}

describe("the windows end on the impact tick (B-13, spec §5.0)", () => {
  test.each([
    [WINDUP - 4, "burned"],
    [WINDUP - 3, "parried"],
    [WINDUP - 2, "parried"],
    [WINDUP - 1, "perfectParry"],
    [WINDUP, "perfectParry"],
  ] as const)("a press at tick %i: %s", (tick, outcome) => {
    const { state, events } = parryAt(tick);
    if (outcome === "burned") {
      expect(of(events, "hit")).toMatchObject([
        // The burned press is a normal tap: the triangle's own blow.
        { tick, target: { id: 2 } },
        { tick: WINDUP, target: { id: 1 } },
      ]);
      expect(of(events, "parried")).toEqual([]);
      expect(of(events, "perfectParry")).toEqual([]);
      // The battle says the press came too early (AD1).
      expect(of(events, "parryBurned")).toMatchObject([
        { tick, participant: { id: 1 }, cell: triangle(state).cell },
      ]);
      return;
    }
    expect(of(events, "parryBurned")).toEqual([]);
    expect(of(events, outcome)).toMatchObject([
      {
        tick: WINDUP,
        participant: { id: 1 },
        from: { id: 2 },
        kind: "melee",
        cell: triangle(state).cell,
      },
    ]);
    const other = outcome === "parried" ? "perfectParry" : "parried";
    expect(of(events, other)).toEqual([]);
    // No hit either way, and the live press fired nothing (B-16).
    expect(of(events, "hit")).toEqual([]);
    expect(of(events, "attacked").map((e) => e.tick)).toEqual([WINDUP]);
    expect(triangle(state).hp).toBe(triangle(state).maxHp);
    expect(state.idleTicks).toBe(state.tick);
    expect(triangle(state).kit.attempts).toEqual([]);
  });

  test("a press after the impact finds no threat: a normal tap", () => {
    const { events } = parryAt(WINDUP + 1);
    expect(of(events, "hit")).toMatchObject([
      { tick: WINDUP, target: { id: 1 } },
      { tick: WINDUP + 1, target: { id: 2 } },
    ]);
  });

  test("a window longer than the wind-up starts with it", () => {
    const { events } = parryAt(1, (p) => (p.kits.parry.windowMs = 1000));
    expect(of(events, "parried")).toHaveLength(1);
  });

  test("with the Parry off, a press in the window is a normal tap", () => {
    const { events } = parryAt(WINDUP - 1, (p) => (p.kits.parry.enabled = 0));
    expect(of(events, "hit")).toHaveLength(2);
  });
});

describe("the press: tap and hold (B-11, B-16)", () => {
  /** The triangle holds Space from `from` for `ticks`, then lets go. */
  function holdAt(from: number, ticks: number, edit: Edit = () => {}) {
    const state = arena(["square"], edit);
    const script: Record<number, unknown[]> = { 0: tap(2) };
    script[from] = [...(script[from] ?? []), ...press(1)];
    script[from + ticks] = [intent(1, false)];
    const events = play(state, WINDUP + 8, script);
    return { state, events };
  }

  test("a hold of tapMs is a tap: it parries and fires nothing", () => {
    // tapMs 150: 3 ticks.
    const { events } = holdAt(WINDUP - 3, 3);
    expect(of(events, "parried")).toHaveLength(1);
    expect(of(events, "guard")).toEqual([]);
    expect(of(events, "attacked").map((e) => e.tick)).toEqual([WINDUP]);
  });

  test("one tick longer, the guard rises; it parries all the same", () => {
    const { events } = holdAt(WINDUP - 3, 4);
    expect(of(events, "parried")).toHaveLength(1);
    expect(of(events, "guard")[0]).toMatchObject({ up: true, tick: WINDUP });
    // Released past the tap window: the basic attack, as a guard's release.
    expect(of(events, "hit")).toMatchObject([{ target: { id: 2 } }]);
  });

  test("a hold started inside the window parries, then guards", () => {
    const { state, events } = holdAt(WINDUP - 2, 20);
    expect(of(events, "parried")).toHaveLength(1);
    expect(triangle(state).kit.guard).toBe(true);
  });

  test("a hold started before the window burns, and the guard blocks", () => {
    const { state, events } = holdAt(2, 20, (p) => {
      p.kits.guard.blocksMelee = 1;
    });
    expect(of(events, "parried")).toEqual([]);
    expect(of(events, "blocked")).toMatchObject([{ tick: WINDUP }]);
    expect(triangle(state).kit.guard).toBe(true);
    expect(triangle(state).kit.attempts).toEqual([]);
  });

  test("a held Space makes no attempt", () => {
    // Held from before the wind-up started: no press while it is down.
    const { state, events } = holdAt(0, 20);
    expect(of(events, "hit")).toMatchObject([{ target: { id: 1 } }]);
    expect(triangle(state).kit.attempts).toEqual([]);
  });

  test("the AI's tap is a press", () => {
    // It decides every 8 ticks from tick 0: at tick 8 its tap is Perfect.
    const state = arena(["square"], (p) => {
      p.ai.normal.decisionMs = 400;
      p.ai.normal.decisionJitterMs = 0;
    });
    const ai = triangle(state);
    ai.controller = "gambits";
    ai.gambits = [
      {
        when: { type: "enemyAligned" },
        then: { type: "attack", target: { by: "nearest" } },
      },
    ];
    const events = play(state, WINDUP + 1, { 0: tap(2) });
    expect(of(events, "perfectParry")).toMatchObject([{ tick: WINDUP }]);
    // Its first decision, at tick 0, found no threat: a normal tap.
    expect(of(events, "hit")).toMatchObject([{ tick: 0, target: { id: 2 } }]);
  });
});

describe("direction (B-12, B-15, B-17c)", () => {
  test.each<Dir>(["up", "right"])(
    "facing %s, it is no threat: a normal press",
    (facing) => {
      const state = arena(["square"]);
      triangle(state).facing = facing;
      const events = play(state, WINDUP + 1, {
        0: tap(2),
        [WINDUP - 1]: tap(1),
      });
      expect(of(events, "parried")).toEqual([]);
      expect(of(events, "perfectParry")).toEqual([]);
      expect(of(events, "attacked").map((e) => e.tick)).toEqual([
        WINDUP - 1,
        WINDUP,
      ]);
      expect(triangle(state).hp).toBeLessThan(triangle(state).maxHp);
    },
  );

  test("turned away between the press and the impact, it is hit", () => {
    const state = arena(["square"]);
    const events = play(state, WINDUP + 1, {
      0: tap(2),
      [WINDUP - 3]: tap(1),
      [WINDUP - 1]: [{ type: "face", id: 1, dir: "up" }],
    });
    expect(of(events, "parried")).toEqual([]);
    expect(of(events, "hit")).toMatchObject([{ target: { id: 1 } }]);
  });
});

describe("one attempt per threat (B-13, B-14, R6)", () => {
  test("a second press against the same threat makes no attempt", () => {
    const state = arena(["square"]);
    const events = play(state, WINDUP + 1, {
      0: tap(2),
      [WINDUP - 4]: tap(1),
      [WINDUP - 1]: tap(1),
    });
    expect(of(events, "parried")).toEqual([]);
    expect(of(events, "perfectParry")).toEqual([]);
    // Both presses were normal taps; the cooldown let only the first out.
    expect(of(events, "hit")).toMatchObject([
      { tick: WINDUP - 4, target: { id: 2 } },
      { tick: WINDUP, target: { id: 1 } },
    ]);
  });

  test("a new attack after a burned one can be parried", () => {
    // The square's 1 000 ms cooldown: its next tap starts at tick 20.
    const state = arena(["square"]);
    const events = play(state, 31, {
      0: tap(2),
      [WINDUP - 4]: tap(1),
      20: tap(2),
      [20 + WINDUP - 1]: tap(1),
    });
    expect(of(events, "hit")).toMatchObject([
      { tick: WINDUP - 4, target: { id: 2 } },
      { tick: WINDUP, target: { id: 1 } },
    ]);
    expect(of(events, "perfectParry")).toMatchObject([{ tick: 20 + WINDUP }]);
  });
});

describe("overlapping threats (B-13, B-14, R7)", () => {
  /** Two squares in a row, reach 2: 2 at (3, 3), 3 at (2, 3). */
  const reach2: Edit = (p) => {
    p.dna.square.range = 2;
    p.kits.dodge.enabled = 1;
  };

  test("the earliest impact is selected; the other lands", () => {
    const state = arena(["square", "square"], reach2);
    const events = play(state, 14, {
      0: tap(2),
      2: tap(3),
      [WINDUP - 2]: tap(1),
    });
    expect(of(events, "parried")).toMatchObject([
      { tick: WINDUP, from: { id: 2 } },
    ]);
    expect(of(events, "hit")).toMatchObject([
      { tick: WINDUP + 2, by: { id: 3 }, target: { id: 1 } },
    ]);
  });

  test("equal impacts: the lowest id; the other lands", () => {
    const state = arena(["square", "square"], reach2);
    const events = play(state, 12, {
      0: [...tap(2), ...tap(3)],
      [WINDUP - 2]: tap(1),
    });
    expect(of(events, "parried")).toMatchObject([{ from: { id: 2 } }]);
    expect(of(events, "hit")).toMatchObject([{ tick: WINDUP, by: { id: 3 } }]);
  });

  test("the selected one cancelled: the press does not pass on", () => {
    const state = arena(["square", "square"], reach2);
    const events = play(state, 12, {
      0: [...tap(2), ...tap(3)],
      [WINDUP - 3]: tap(1),
      [WINDUP - 2]: [{ type: "dodge", id: 2, dir: "up" }],
    });
    expect(of(events, "windupCancelled")).toMatchObject([
      { participant: { id: 2 }, reason: "dodge" },
    ]);
    expect(of(events, "parried")).toEqual([]);
    expect(of(events, "hit")).toMatchObject([
      { tick: WINDUP, by: { id: 3 }, target: { id: 1 } },
    ]);
    expect(triangle(state).kit.attempts).toEqual([]);
  });
});

describe("projectile threats (B-12, B-15, R8)", () => {
  /**
   * The circle (2) at (0, 3) facing right shoots at tick 0; the triangle at
   * (6, 3): its shot (12 cells/s, range 6) enters the triangle's cell at
   * tick 8.
   */
  const SHOT = 8;
  function shot(edit: Edit = () => {}, rows: string[] = FIELD) {
    const params = paramsWith((p) => {
      duelist(p);
      edit(p);
    });
    const setup = setupOf(rows, [[member("triangle")], [member("circle")]]);
    const state = humans(createBattle(setup, params));
    put(state, 1, 6, 3, "left");
    put(state, 2, 0, 3, "right");
    return state;
  }

  test("the prediction is the tick the shot reaches a still target", () => {
    const state = shot();
    const predicted: number[] = [];
    const events = play(state, 1, { 0: tap(2) });
    while (state.projectiles.length > 0) {
      predicted.push(
        projectileImpact(state, state.projectiles[0]!, triangle(state).cell)!,
      );
      events.push(...stepBattle(state, []));
    }
    expect(of(events, "hit")).toMatchObject([{ tick: SHOT }]);
    expect(new Set(predicted)).toEqual(new Set([SHOT]));
  });

  test("a predicted frontal shot is parried, and ends", () => {
    const state = shot();
    const events = play(state, SHOT + 1, { 0: tap(2), [SHOT - 2]: tap(1) });
    expect(of(events, "parried")).toMatchObject([
      { tick: SHOT, from: { id: 2 }, kind: "projectile" },
    ]);
    expect(of(events, "hit")).toEqual([]);
    expect(state.projectiles).toEqual([]);
  });

  test("beyond the horizon it is no threat", () => {
    // 100 ms: only a shot landing this tick or the next is a threat.
    const state = shot((p) => {
      p.kits.parry.projectileThreatMs = 100;
      p.kits.parry.perfectWindowMs = 100;
    });
    const events = play(state, SHOT + 1, { 0: tap(2), [SHOT - 2]: tap(1) });
    expect(of(events, "parried")).toEqual([]);
    expect(of(events, "hit")).toMatchObject([{ target: { id: 1 } }]);
  });

  test("a fan lane is no threat", () => {
    const state = shot((p) => (p.kits.fan.enabled = 1));
    // The circle holds the fan 10 ticks: range 5, its front lane on row 3.
    const events = play(state, 30, {
      0: [intent(2, true)],
      10: [intent(2, false)],
      14: tap(1),
    });
    expect(of(events, "fan")).toHaveLength(1);
    expect(of(events, "parried")).toEqual([]);
    expect(triangle(state).kit.attempts).toEqual([]);
  });

  test("behind a rock it is no threat", () => {
    const rows = FIELD.map((row, y) => (y === 3 ? ".....#..." : row));
    const state = shot(() => {}, rows);
    play(state, 2, { 0: tap(2) });
    stepBattle(state, tap(1));
    expect(triangle(state).kit.attempts).toEqual([]);
  });

  test("a burned prediction stays burned after the triangle moves", () => {
    const state = shot();
    put(state, 1, 5, 3);
    // Burned at tick 1 (impact 6), then a step back and a turn to face it.
    play(state, 4, {
      0: tap(2),
      1: tap(1),
      2: [intent(1, false, "right")],
      3: [intent(1, false), { type: "face", id: 1, dir: "left" }],
    });
    expect(triangle(state).kit.attempts).toMatchObject([{ live: false }]);
    const impact = projectileImpact(
      state,
      state.projectiles[0]!,
      triangle(state).cell,
    )!;
    const events = play(state, impact + 1, { [impact - 1]: tap(1) });
    expect(of(events, "perfectParry")).toEqual([]);
    expect(of(events, "hit")).toMatchObject([
      { tick: impact, target: { id: 1 } },
    ]);
  });
});

describe("what the Parry beats and what it does not need (B-17..B-17b)", () => {
  test("a released strike above the break threshold is parried", () => {
    const state = arena(["square"], (p) => (p.kits.strike.enabled = 1));
    // 15 ticks of a 20-tick bar, released at tick 15: it lands at 24.
    const events = play(state, 26, {
      0: [intent(2, true)],
      15: [intent(2, false)],
      [15 + WINDUP - 1]: tap(1),
    });
    expect(of(events, "strike")).toHaveLength(1);
    expect(of(events, "perfectParry")).toMatchObject([{ tick: 15 + WINDUP }]);
    expect(of(events, "hit")).toEqual([]);
    expect(of(events, "guardBroken")).toEqual([]);
  });

  test("a Parry cancels the triangle's own pending wind-up", () => {
    // The triangle's own blow winds up 500 ms from tick 0: it would land
    // at 10, after the square's at 9.
    const state = arena(["square"], (p) => (p.dna.triangle.windupMs = 500));
    const events = play(state, 12, {
      0: [...tap(1), ...tap(2)],
      [WINDUP - 1]: tap(1),
    });
    expect(of(events, "perfectParry")).toMatchObject([{ tick: WINDUP }]);
    expect(of(events, "windupCancelled")).toMatchObject([
      { tick: WINDUP, participant: { id: 1 }, reason: "parry" },
    ]);
    expect(of(events, "hit")).toEqual([]);
  });

  test("after a guard released, a press parries in the guard's cooldown", () => {
    const state = arena(["square"]);
    const events = play(state, 22, {
      0: press(1),
      6: [intent(1, false)],
      10: tap(2),
      [10 + WINDUP - 1]: tap(1),
    });
    expect(of(events, "guard")).toMatchObject([{ up: true }, { up: false }]);
    expect(triangle(state).kit.skillCooldownTicks).toBeGreaterThan(0);
    expect(of(events, "perfectParry")).toMatchObject([{ tick: 10 + WINDUP }]);
  });

  test("a stunned triangle still parries", () => {
    const state = arena(["square"]);
    triangle(state).kit.stunTicks = 15;
    const events = play(state, WINDUP + 1, {
      0: tap(2),
      [WINDUP - 1]: tap(1),
    });
    expect(of(events, "perfectParry")).toHaveLength(1);
  });
});

describe("an attempt across a snapshot (spec S-3)", () => {
  test("serialize, restore and replay with a live attempt: the same", () => {
    const state = arena(["square"]);
    play(state, WINDUP - 1, { 0: tap(2), [WINDUP - 3]: tap(1) });
    expect(triangle(state).kit.attempts).toMatchObject([{ live: true }]);
    const copy = restoreBattle(serializeBattle(state));
    const events = run(state, 4);
    expect(run(copy, 4)).toEqual(events);
    expect(serializeBattle(copy)).toBe(serializeBattle(state));
    expect(of(events, "parried")).toHaveLength(1);
  });
});
