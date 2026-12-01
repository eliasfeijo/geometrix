// The melee wind-up (arcane duelist spec section 5.2, B-6..B-10), on text
// arenas: the blow is fixed at its start and lands at its impact tick.

import { describe, expect, test } from "vitest";
import { validateCommand } from "../src/commands.ts";
import type { BattleEvent } from "../src/events.ts";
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

const types = (events: BattleEvent[]) => events.map((e) => e.type);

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

describe("rooted while winding up (B-8)", () => {
  test("a held direction neither turns nor walks it; after the impact it walks on", () => {
    const state = duel();
    run(state, 1, [tap]);
    const start = square(state).cell;
    run(state, SQUARE_WINDUP - 1, [walk(1, "up")]);
    expect(square(state).facing).toBe("right");
    expect(square(state).cell).toBe(start);
    // Its points filled as when standing: one step's worth, no more.
    expect(square(state).movePoints).toBe(6000);
    const impact = run(state, 1);
    expect(ticksOf(impact, "hit")).toEqual([SQUARE_WINDUP]);
    expect(square(state).facing).toBe("up");
    expect(square(state).cell).toBe(start - state.arena.width);
  });

  test("the walk after the impact keeps the pace of one that stood", () => {
    const rooted = duel();
    run(rooted, 1, [tap]);
    run(rooted, SQUARE_WINDUP - 1, [walk(1, "up")]);
    const stood = duel();
    run(stood, SQUARE_WINDUP - 1);
    run(stood, 1, [walk(1, "up")]);
    const cells = (state: BattleState) => {
      const seen: number[] = [];
      for (let i = 0; i < 24; i++) {
        stepBattle(state, []);
        seen.push(square(state).cell);
      }
      return seen;
    };
    run(rooted, 1);
    expect(cells(rooted)).toEqual(cells(stood));
  });

  test("a key let go before the impact does not walk it", () => {
    const state = duel();
    run(state, 1, [tap]);
    const start = square(state).cell;
    run(state, 3, [walk(1, "up")]);
    run(state, SQUARE_WINDUP, [walk(1, null)]);
    expect(square(state).cell).toBe(start);
    expect(square(state).facing).toBe("right");
  });

  test("a face command is refused", () => {
    const state = duel();
    run(state, 1, [tap]);
    expect(validateCommand(state, { type: "face", id: 1, dir: "up" })).toBe(
      "winding up",
    );
    run(state, 1, [{ type: "face", id: 1, dir: "up" }]);
    expect(square(state).facing).toBe("right");
  });
});

describe("what cancels a wind-up (B-8)", () => {
  /**
   * The triangle's melee basic winding up 250 ms (1) against a square (2)
   * with its strike, both human.
   */
  function triangleDuel(triangleHp = 200): BattleState {
    const params = paramsWith((p) => {
      p.dna.triangle.projectileCellsPerSecond = 0;
      p.dna.triangle.range = 1;
      p.dna.triangle.windupMs = 250;
      p.kits.strike.enabled = 1;
    });
    const setup = setupOf(FIELD, [
      [member("triangle", { hp: triangleHp })],
      [member("square")],
    ]);
    const state = humans(createBattle(setup, params));
    put(state, 1, 3, 3, "right");
    put(state, 2, 4, 3, "left");
    return state;
  }

  test("a dodge: the cooldown stays spent and the dash moves", () => {
    const state = duel((p) => (p.kits.dodge.enabled = 1));
    const start = square(state).cell;
    const events = run(state, 3, [space(true)]);
    events.push(...run(state, 40, [{ type: "dodge", id: 1, dir: "up" }]));
    expect(events.filter((e) => e.type === "windupCancelled")).toMatchObject([
      { tick: 3, reason: "dodge", participant: { id: 1 } },
    ]);
    expect(square(state).cell).not.toBe(start);
    // The next wind-up waits for the cooldown started at tick 0.
    expect(ticksOf(events, "windup")).toEqual([0, 20, 40]);
    expect(ticksOf(events, "hit")).toEqual([]);
  });

  test("a stun applied before the impact", () => {
    const state = triangleDuel();
    run(state, 1, [{ type: "attackOnce", id: 1 }]);
    expect(state.participants[0]!.kit.windup?.impactTick).toBe(5);
    const events = run(state, 10, [{ type: "attackOnce", id: 2 }]);
    expect(ticksOf(events, "stunned")).toEqual([1]);
    expect(events.filter((e) => e.type === "windupCancelled")).toMatchObject([
      { tick: 1, reason: "stun" },
    ]);
    expect(ticksOf(events, "attacked")).toEqual([1]);
    expect(state.participants[1]!.hp).toBe(300);
  });

  test("death", () => {
    const state = triangleDuel(10);
    run(state, 1, [{ type: "attackOnce", id: 1 }]);
    const events = run(state, 10, [{ type: "attackOnce", id: 2 }]);
    expect(types(events)).toEqual(
      expect.arrayContaining(["windupCancelled", "died"]),
    );
    const cancelled = events.findIndex((e) => e.type === "windupCancelled");
    expect(events[cancelled]).toMatchObject({ tick: 1, reason: "death" });
    expect(events[cancelled + 1]).toMatchObject({ type: "died" });
    expect(state.participants.map((p) => p.id)).toEqual([2]);
    expect(state.participants[0]!.hp).toBe(300);
  });
});

describe("a wind-up across a snapshot (spec S-3)", () => {
  test("serialize, restore and replay mid-wind-up give the same hash", () => {
    const state = duel();
    run(state, 4, [tap, walk(2, "up")]);
    expect(square(state).kit.windup).not.toBeNull();
    const copy = restoreBattle(serializeBattle(state));
    run(state, 12, [walk(1, "down")]);
    run(copy, 12, [walk(1, "down")]);
    expect(serializeBattle(copy)).toBe(serializeBattle(state));
    expect(square(state).kit.windup).toBeNull();
  });
});

describe("the triangle's melee basic by its DNA's data (B-1..B-5a)", () => {
  /** The triangle (1) at (2, 3) facing right, a square (2) `gap` cells ahead. */
  function melee(gap: number, edit: Edit = () => {}): BattleState {
    const params = paramsWith((p) => {
      p.dna.triangle.projectileCellsPerSecond = 0;
      p.dna.triangle.range = 1;
      edit(p);
    });
    const setup = setupOf(FIELD, [[member("triangle")], [member("square")]]);
    const state = humans(createBattle(setup, params));
    put(state, 1, 2, 3, "right");
    put(state, 2, 2 + gap, 3, "left");
    return state;
  }
  const strike = { type: "attackOnce", id: 1 };

  test("a blow on the cell in front, with no shot and no stun", () => {
    const state = melee(1);
    const events = run(state, 1, [strike]);
    expect(ticksOf(events, "hit")).toEqual([0]);
    expect(ticksOf(events, "stunned")).toEqual([]);
    expect(state.projectiles).toEqual([]);
    expect(state.participants[1]!.hp).toBe(300 - 20);
  });

  test("reach 1: an enemy two cells away is missed", () => {
    const state = melee(2);
    const events = run(state, 10, [strike]);
    expect(ticksOf(events, "attacked")).toEqual([0]);
    expect(ticksOf(events, "hit")).toEqual([]);
    expect(state.projectiles).toEqual([]);
  });

  test("with the lance on, reach 2 as today", () => {
    const state = melee(2, (p) => (p.kits.lance.enabled = 1));
    const events = run(state, 1, [strike]);
    expect(ticksOf(events, "hit")).toEqual([0]);
  });

  test("its wind-up lands 250 ms later, the lance's too", () => {
    for (const lance of [0, 1]) {
      const state = melee(1 + lance, (p) => {
        p.dna.triangle.windupMs = 250;
        p.kits.lance.enabled = lance;
      });
      const events = run(state, 6, [strike]);
      expect(ticksOf(events, "windup")).toEqual([0]);
      expect(ticksOf(events, "hit")).toEqual([5]);
    }
  });

  test("the gambits fight with it from the next cell", () => {
    const state = melee(4);
    for (const p of state.participants) {
      p.controller = "gambits";
      p.gambits = [
        {
          when: { type: "always" },
          then: { type: "attack", target: { by: "nearest" } },
        },
      ];
    }
    let hits = 0;
    for (let i = 0; i < 200 && state.ended === null; i++) {
      for (const event of stepBattle(state, [])) {
        if (event.type !== "hit" || event.by.id !== 1) continue;
        hits += 1;
        if (state.participants.length < 2) continue;
        // Side by side on the 9-wide field: one cell apart, or one row.
        const [a, b] = state.participants.map((p) => p.cell);
        expect([1, 9]).toContain(Math.abs(a! - b!));
      }
      expect(state.projectiles).toEqual([]);
    }
    expect(hits).toBeGreaterThan(0);
  });
});

describe("the wind-up in the view (B-7, B-10)", () => {
  test("its direction, impact tick and threatened cells, then nothing", () => {
    const state = duel((p) => (p.kits.lance.enabled = 0));
    run(state, 1, [tap]);
    const view = battleView(state);
    expect(view.participants[0]!.kit.windup).toEqual({
      id: square(state).kit.windup!.id,
      dir: "right",
      impactTick: SQUARE_WINDUP,
      cells: [square(state).cell + 1],
    });
    expect(view.participants[1]!.kit.windup).toBeNull();
    run(state, SQUARE_WINDUP);
    expect(battleView(state).participants[0]!.kit.windup).toBeNull();
  });

  test("the threatened cells stop at rock", () => {
    const params = paramsWith((p) => {
      p.dna.triangle.projectileCellsPerSecond = 0;
      p.dna.triangle.windupMs = 250;
      p.kits.lance.enabled = 1;
      p.kits.lance.range = 3;
    });
    const rows = [...FIELD];
    rows[3] = ".1..#..2.";
    const setup = setupOf(rows, [[member("triangle")], [member("square")]]);
    const state = humans(createBattle(setup, params));
    put(state, 1, 2, 3, "right");
    put(state, 2, 6, 3, "left");
    run(state, 1, [tap]);
    const { cells } = battleView(state).participants[0]!.kit.windup!;
    expect(cells).toEqual([3 * 9 + 3]);
  });
});
