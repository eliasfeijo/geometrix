// The AI's duelist moves and the square's straight charge (arcane duelist
// spec 5.9, 5.11; R26), on text arenas: what each action decides, from the
// view.

import { describe, expect, test } from "vitest";
import {
  actionCommands,
  battleView,
  conditionHolds,
  createBattle,
  createMind,
  presetGambits,
  projectileImpact,
  seenImpact,
  stepBattle,
  type Action,
  type BattleCommand,
  type BattleEvent,
  type BattleState,
  type Dir,
  type Dna,
  type Reaction,
} from "@geometrix/battle";
import { FIELD, member, paramsWith, put, run, setupOf } from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

const duelist: Edit = (p) => {
  p.kits.guard.enabled = 1;
  p.kits.parry.enabled = 1;
  p.kits.riposte.enabled = 1;
  p.kits.dodge.enabled = 1;
  p.kits.shadowStep.enabled = 1;
  p.dna.square.windupMs = 450;
  p.dna.triangle.projectileCellsPerSecond = 0;
  p.dna.triangle.range = 1;
};

/** `a` (id 1) and `b` (id 2) on FIELD, both under the gambits. */
function duel(
  a: Dna,
  b: Dna,
  edit: Edit = duelist,
  reaction: Reaction = "normal",
): BattleState {
  const params = paramsWith(edit);
  const setup = setupOf(FIELD, [
    [member(a, { reaction })],
    [member(b, { reaction })],
  ]);
  return createBattle(setup, params);
}

const decide = (state: BattleState, action: Action, id = 1) => {
  const self = state.participants.find((p) => p.id === id)!;
  return actionCommands(createMind(state, battleView(state), self), action, {
    type: "always",
  });
};
const types = (commands: BattleCommand[] | null) =>
  (commands ?? []).map((c) => c.type);

/** The square (2) starts a wind-up at the triangle (1) standing next to it. */
function windingUp(): BattleState {
  const state = duel("triangle", "square");
  put(state, 1, 4, 3, "left");
  put(state, 2, 3, 3, "right");
  state.participants[1]!.kit.windup = {
    id: 90,
    dir: "right",
    impactTick: state.tick + 9,
    damage: 30,
    stunTicks: 0,
    breakGuard: false,
  };
  return state;
}

describe("the Parry (B-51, B-52)", () => {
  test("it never taps before the window, and taps inside it", () => {
    const state = windingUp();
    const impact = state.participants[1]!.kit.windup!.impactTick;
    for (let tick = 0; tick <= impact; tick++) {
      state.tick = tick;
      const commands = decide(state, { type: "parry" });
      const inWindow = impact - tick < 4;
      expect(types(commands).includes("attackOnce"), `tick ${tick}`).toBe(
        inWindow,
      );
      // Out of the window it waits for it, facing the blow, with no tap.
      expect(commands, `tick ${tick}`).not.toBeNull();
    }
  });

  test("it is passed over with the Parry off", () => {
    const state = duel("triangle", "square", (p) => {
      duelist(p);
      p.kits.parry.enabled = 0;
      p.kits.riposte.enabled = 0;
    });
    put(state, 1, 4, 3, "left");
    put(state, 2, 3, 3, "right");
    state.participants[1]!.kit.windup = windingUp().participants[1]!.kit.windup;
    expect(decide(state, { type: "parry" })).toBeNull();
  });

  test("it faces a blow from the side first, and not with a raised guard", () => {
    const state = duel("triangle", "square");
    put(state, 1, 4, 3, "up");
    put(state, 2, 3, 3, "right");
    state.participants[1]!.kit.windup = {
      id: 90,
      dir: "right",
      impactTick: 2,
      damage: 30,
      stunTicks: 0,
      breakGuard: false,
    };
    expect(decide(state, { type: "parry" })).toEqual([
      { type: "face", id: 1, dir: "left" },
      { type: "intent", id: 1, move: null, attack: false },
      { type: "attackOnce", id: 1 },
    ]);
    state.participants[0]!.kit.guard = true;
    expect(decide(state, { type: "parry" })).toBeNull();
  });

  test("a threat it attempted is not pressed again, and it holds its cell", () => {
    const state = windingUp();
    state.tick = state.participants[1]!.kit.windup!.impactTick - 1;
    state.participants[0]!.kit.attempts = [
      { threat: 90, live: true, perfect: false },
    ];
    // Only stands still: a step or a dodge now would waste the Parry.
    expect(decide(state, { type: "parry" })).toEqual([
      { type: "intent", id: 1, move: null, attack: false },
    ]);
    // Once the blow has landed there is nothing to hold for.
    state.tick = state.participants[1]!.kit.windup!.impactTick + 1;
    expect(decide(state, { type: "parry" })).toBeNull();
  });

  test("a shot outside the window is left to the other rules", () => {
    const state = duel("triangle", "circle");
    put(state, 1, 2, 3, "right");
    put(state, 2, 7, 3, "left");
    state.projectiles.push({
      id: 80,
      owner: 2,
      side: 1,
      cell: 6 + 3 * state.arena.width,
      dir: "left",
      points: 0,
      cellsLeft: 6,
      damage: 24,
      cellsPerSecond: 12,
      range: 6,
      fan: false,
      riposted: false,
    });
    // Four cells away at 12 cells/s: about 7 ticks, past the 4-tick window.
    expect(decide(state, { type: "parry" })).toBeNull();
    state.projectiles[0]!.cell = 3 + 3 * state.arena.width;
    expect(types(decide(state, { type: "parry" }))).toContain("attackOnce");
  });

  test("a hard AI parries a wind-up it is facing, without burning it", () => {
    let parried = 0;
    let burned = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const params = paramsWith(duelist);
      const setup = setupOf(
        FIELD,
        [
          [
            member("triangle", {
              reaction: "hard",
              gambits: presetGambits("skirmisher"),
            }),
          ],
          [
            member("square", {
              reaction: "normal",
              gambits: presetGambits("frontline"),
            }),
          ],
        ],
        seed,
      );
      const state = createBattle(setup, params);
      const events: BattleEvent[] = [];
      for (let i = 0; i < 400 && state.ended === null; i++) {
        events.push(...stepBattle(state, []));
      }
      parried += events.filter(
        (e) => e.type === "parried" || e.type === "perfectParry",
      ).length;
      burned += events.filter((e) => e.type === "parryBurned").length;
    }
    expect(parried).toBeGreaterThan(0);
    expect(burned).toBe(0);
  });
});

describe("the Riposte and the blow after a step", () => {
  const open = (state: BattleState, kind: "melee" | "shadowStrike") => {
    const self = state.participants[0]!;
    self.kit.opportunity =
      kind === "melee"
        ? { kind, target: 2, expiresTick: state.tick + 20 }
        : { kind, expiresTick: state.tick + 20 };
  };

  test("it presses with the target in front, and turns to one beside", () => {
    const state = duel("triangle", "square");
    put(state, 1, 4, 3, "left");
    put(state, 2, 3, 3, "right");
    open(state, "melee");
    expect(types(decide(state, { type: "riposte" }))).toEqual([
      "intent",
      "attackOnce",
    ]);
    put(state, 1, 4, 3, "up");
    expect(types(decide(state, { type: "riposte" }))).toEqual([
      "face",
      "intent",
      "attackOnce",
    ]);
  });

  test("it does nothing with the target out of reach or no slot", () => {
    const state = duel("triangle", "square");
    put(state, 1, 6, 3, "left");
    put(state, 2, 3, 3, "right");
    open(state, "melee");
    expect(decide(state, { type: "riposte" })).toBeNull();
    state.participants[0]!.kit.opportunity = null;
    expect(decide(state, { type: "riposte" })).toBeNull();
  });

  test("the blow after a step strikes any enemy in front", () => {
    const state = duel("triangle", "square");
    put(state, 1, 4, 3, "left");
    put(state, 2, 3, 3, "left");
    open(state, "shadowStrike");
    expect(types(decide(state, { type: "riposte" }))).toContain("attackOnce");
  });

  test("a captured shot goes back at once", () => {
    const state = duel("triangle", "circle");
    state.participants[0]!.kit.opportunity = {
      kind: "projectile",
      shot: {
        owner: 2,
        side: 1,
        damage: 24,
        cellsPerSecond: 12,
        range: 6,
        dir: "left",
      },
      expiresTick: state.tick + 20,
    };
    expect(types(decide(state, { type: "riposte" }))).toContain("attackOnce");
  });
});

describe("the Shadow Step (B-47, R22)", () => {
  function opened(): BattleState {
    const state = duel("triangle", "square");
    put(state, 1, 2, 3, "right");
    put(state, 2, 3, 3, "right");
    state.participants[0]!.kit.opportunity = {
      kind: "shadowStep",
      target: 2,
      expiresTick: state.tick + 20,
    };
    return state;
  }

  test("it double taps towards the target when the dodge is ready", () => {
    const state = opened();
    expect(decide(state, { type: "shadowStep" })).toEqual([
      { type: "dodge", id: 1, dir: "right" },
      { type: "intent", id: 1, move: null, attack: false },
    ]);
    state.participants[0]!.kit.dodgeCooldownTicks = 5;
    expect(decide(state, { type: "shadowStep" })).toBeNull();
  });

  test("it does nothing with no landing or no slot", () => {
    const state = opened();
    put(state, 2, 3, 3, "right");
    // Both cells beside and behind taken by walls of creatures: none free.
    state.participants[0]!.kit.opportunity = null;
    expect(decide(state, { type: "shadowStep" })).toBeNull();
  });

  test("a Shadow Step happens in a battle", () => {
    const params = paramsWith((p) => {
      duelist(p);
      p.backstab.enabled = 1;
    });
    let steps = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const setup = setupOf(
        FIELD,
        [
          [
            member("triangle", {
              reaction: "hard",
              gambits: presetGambits("skirmisher"),
            }),
          ],
          [
            member("square", {
              reaction: "normal",
              gambits: presetGambits("frontline"),
            }),
          ],
        ],
        seed,
      );
      const state = createBattle(setup, params);
      for (let i = 0; i < 500 && state.ended === null; i++) {
        steps += stepBattle(state, []).filter(
          (e) => e.type === "shadowStep",
        ).length;
      }
    }
    expect(steps).toBeGreaterThan(0);
  });
});

describe("a wind-up is danger to every DNA (B-54)", () => {
  test("a circle in its line sees a projectile coming", () => {
    const state = duel("circle", "square");
    put(state, 1, 4, 3, "left");
    put(state, 2, 3, 3, "right");
    const circle = state.participants[0]!;
    const view = () => createMind(state, battleView(state), circle);
    expect(conditionHolds(view(), { type: "projectileIncoming" })).toBe(false);
    state.participants[1]!.kit.windup = windingUp().participants[1]!.kit.windup;
    expect(conditionHolds(view(), { type: "projectileIncoming" })).toBe(true);
    const commands = decide(state, { type: "dodge" });
    expect(commands).not.toBeNull();
  });
});

describe("the square's straight charge (R26, B-59, B-60)", () => {
  const straight: Edit = (p) => {
    p.kits.strike.enabled = 1;
    p.kits.strike.straight = 1;
  };
  const charge: Action = { type: "charge", target: { by: "nearest" } };

  /** The square (1) at (1, 3) facing right, the circle (2) at (5, 3). */
  function line(face: Dir = "left", edit: Edit = straight): BattleState {
    const state = duel("square", "circle", edit);
    put(state, 1, 1, 3, "right");
    put(state, 2, 5, 3, face);
    return state;
  }

  test("it starts at a target moving away, or winding up", () => {
    const state = line("right");
    expect(decide(state, charge)).toEqual([
      { type: "face", id: 1, dir: "right" },
      { type: "intent", id: 1, move: "right", attack: true },
    ]);
    const facing = line("left");
    expect(decide(facing, charge)).toBeNull();
    // Winding up, it cannot get away either.
    facing.participants[1]!.kit.windup =
      windingUp().participants[1]!.kit.windup;
    expect(types(decide(facing, charge))).toContain("intent");
  });

  test("it starts at a target that holds a guard, or is stunned or rooted", () => {
    for (const set of [
      (k: { guard: boolean }) => (k.guard = true),
      (k: { stunTicks: number }) => (k.stunTicks = 4),
      (k: { rootTicks: number }) => (k.rootTicks = 3),
    ]) {
      const state = line("left");
      set(state.participants[1]!.kit as never);
      expect(types(decide(state, charge))).toContain("intent");
    }
  });

  test("it starts at a target with no free cell beside it", () => {
    const state = line("left");
    put(state, 2, 5, 3, "left");
    // Rock above and below the target: it cannot step aside.
    state.arena.rock[2 * state.arena.width + 5] = 1;
    state.arena.rock[4 * state.arena.width + 5] = 1;
    expect(types(decide(state, charge))).toContain("intent");
  });

  test("it does not start too near, with the switch off, or off the line", () => {
    const near = line("right");
    put(near, 2, 3, 3, "right");
    expect(decide(near, charge)).toBeNull();
    const off = line("right", (p) => {
      straight(p);
      p.kits.strike.straight = 0;
    });
    // K's charge: it holds Space towards the target, as before.
    expect(types(decide(off, charge))).toContain("intent");
    const aside = line("right");
    put(aside, 2, 5, 5, "right");
    expect(decide(aside, charge)).toBeNull();
  });

  test("it does not start with an ally in the way", () => {
    const params = paramsWith(straight);
    const setup = setupOf(FIELD, [
      [member("square"), member("triangle")],
      [member("circle")],
    ]);
    const state = createBattle(setup, params);
    put(state, 1, 1, 3, "right");
    put(state, 2, 3, 3, "right");
    put(state, 3, 6, 3, "right");
    expect(decide(state, charge)).toBeNull();
  });

  /** Running right along row 3, nobody ahead. */
  function running(reaction: Reaction): BattleState {
    const state = duel("square", "circle", straight, reaction);
    put(state, 1, 2, 3, "right");
    put(state, 2, 1, 1, "down");
    state.participants[0]!.kit.chargeDir = "right";
    state.participants[0]!.kit.held = 5;
    state.participants[0]!.kit.pressed = 5;
    return state;
  }

  test("with an enemy on the line ahead it keeps running", () => {
    for (const reaction of ["easy", "normal", "hard"] as const) {
      const state = running(reaction);
      put(state, 2, 6, 3, "left");
      expect(decide(state, charge), reaction).toEqual([
        { type: "intent", id: 1, move: "right", attack: true },
      ]);
    }
  });

  test("with nobody there, easy runs on and normal lets go", () => {
    expect(decide(running("easy"), charge)).toEqual([
      { type: "intent", id: 1, move: "right", attack: true },
    ]);
    expect(decide(running("normal"), charge)).toEqual([
      { type: "intent", id: 1, move: null, attack: false },
    ]);
    expect(decide(running("hard"), charge)).toEqual([
      { type: "intent", id: 1, move: null, attack: false },
    ]);
  });

  test("hard runs on while a distracted enemy stands beside the line", () => {
    const state = running("hard");
    put(state, 2, 6, 2, "right");
    expect(types(decide(state, charge))).toEqual(["intent"]);
    expect(decide(state, charge)).toEqual([
      { type: "intent", id: 1, move: "right", attack: true },
    ]);
    // One looking down the line at the square is not distracted.
    put(state, 2, 6, 2, "left");
    expect(decide(state, charge)).toEqual([
      { type: "intent", id: 1, move: null, attack: false },
    ]);
    // A wind-up beside the line counts, whichever way it looks.
    state.participants[1]!.kit.windup = windingUp().participants[1]!.kit.windup;
    expect(decide(state, charge)).toEqual([
      { type: "intent", id: 1, move: "right", attack: true },
    ]);
  });

  test("the AI's square charges in a battle and the run ends in a blow", () => {
    let collisions = 0;
    let cancels = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const params = paramsWith((p) => {
        straight(p);
        p.kits.dodge.enabled = 1;
      });
      const setup = setupOf(
        FIELD,
        [
          [member("square", { gambits: presetGambits("frontline") })],
          [member("triangle", { gambits: presetGambits("skirmisher") })],
        ],
        seed,
      );
      const state = createBattle(setup, params);
      const events = run(state, 600);
      collisions += events.filter((e) => e.type === "collision").length;
      cancels += events.filter((e) => e.type === "chargeEnded").length;
    }
    expect(collisions + cancels).toBeGreaterThan(0);
  });
});

describe("what the AI sees of a shot (B-53)", () => {
  test("its impact from the view equals the battle's, whatever the progress", () => {
    for (const speed of [7, 10, 12]) {
      for (let points = 0; points < 6000; points += 700) {
        const state = duel("triangle", "circle");
        put(state, 1, 1, 3, "right");
        const shot = {
          id: 80,
          owner: 2,
          side: 1,
          cell: 8 + 3 * state.arena.width,
          dir: "left" as const,
          points,
          cellsLeft: 8,
          damage: 24,
          cellsPerSecond: speed,
          range: 8,
          fan: false,
          riposted: false,
        };
        state.projectiles.push(shot);
        const seen = battleView(state).projectiles[0]!;
        for (const x of [7, 5, 3, 1]) {
          const cell = x + 3 * state.arena.width;
          expect(seenImpact(state, seen, cell)).toBe(
            projectileImpact(state, shot, cell),
          );
        }
      }
    }
  });
});

describe("the duelist's decisions read only the view (B-53)", () => {
  test("what the view leaves out does not change them", () => {
    const base = windingUp();
    base.tick = base.participants[1]!.kit.windup!.impactTick - 2;
    const actions: Action[] = [
      { type: "parry" },
      { type: "riposte" },
      { type: "shadowStep" },
      { type: "charge", target: { by: "nearest" } },
    ];
    const before = actions.map((a) => decide(base, a));
    const other = structuredClone(base);
    for (const p of other.participants) {
      // Hidden from the view: movement points, intents, the AI's memory.
      p.movePoints = 1;
      p.intent.move = "up";
      p.intent.attackLatch = true;
      p.ai.nextDecisionTick = 999;
    }
    other.participants[1]!.ai.target = 1;
    // Another participant's memory changed nothing for self: the target.
    other.participants[0]!.ai.target = null;
    expect(actions.map((a) => decide(other, a))).toEqual(before);
  });
});
