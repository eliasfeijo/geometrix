// The gambits with the kits (M2 kits spec D15, G-1..G-4), on text arenas.

import { describe, expect, test } from "vitest";
import {
  actionCommands,
  battleView,
  copyGambits,
  createBattle,
  createMind,
  type Action,
  type BattleParams,
  type BattleState,
  type Dir,
  type Dna,
} from "@geometrix/battle";
import { FIELD, member, paramsWith, put, setupOf } from "./helpers.ts";

type Edit = Parameters<typeof paramsWith>[0];

/** Participant 1 at (2, 3) facing right, 2 at (5, 3) facing left. */
function duel(a: Dna, b: Dna, edit: Edit): BattleState {
  const params: BattleParams = paramsWith(edit);
  const setup = setupOf(FIELD, [[member(a)], [member(b)]]);
  const state = createBattle(setup, params);
  put(state, 1, 2, 3, "right");
  put(state, 2, 5, 3, "left");
  return state;
}

const one = (state: BattleState) => state.participants[0]!;

const commands = (state: BattleState, action: Action) =>
  actionCommands(createMind(state, battleView(state), one(state)), action, {
    type: "always",
  });

/** A shot of participant 2 on the cell before participant 1, coming at it. */
function incoming(state: BattleState, dir: Dir = "left"): void {
  state.projectiles.push({
    id: state.nextId++,
    owner: 2,
    side: 1,
    cell: one(state).cell + 1,
    dir,
    points: 0,
    cellsLeft: 5,
    damage: 20,
    cellsPerSecond: 10,
    range: 6,
    fan: false,
  });
}

const dashOn: Edit = (p) => {
  p.kits.dodge.enabled = 1;
};

describe("dodge with the dash (G-2)", () => {
  test("dashes out of the line when ready, else steps", () => {
    const state = duel("circle", "circle", dashOn);
    incoming(state);
    const [dash] = commands(state, { type: "dodge" })!;
    expect(dash).toMatchObject({ type: "dodge", id: 1 });
    expect(["up", "down"]).toContain((dash as { dir: Dir }).dir);
    one(state).kit.dodgeCooldownTicks = 5;
    expect(commands(state, { type: "dodge" })![0]).toMatchObject({
      type: "intent",
      attack: false,
    });
  });

  test("dashOnly: the dash or nothing", () => {
    const only: Action = { type: "dodge", dashOnly: true };
    const state = duel("circle", "circle", dashOn);
    incoming(state);
    expect(commands(state, only)![0]).toMatchObject({ type: "dodge" });
    one(state).kit.stunTicks = 3;
    expect(commands(state, only)).toBeNull();
    const off = duel("circle", "circle", () => {});
    incoming(off);
    expect(commands(off, only)).toBeNull();
  });

  test("the list copies dashOnly and the new actions", () => {
    const always = { type: "always" };
    const target = { by: "nearest" };
    const list = [
      { when: always, then: { type: "dodge", dashOnly: true } },
      { when: always, then: { type: "dodge", dashOnly: false } },
      { when: always, then: { type: "charge", target } },
      { when: always, then: { type: "guard", target } },
      { when: always, then: { type: "fan", target } },
    ];
    expect(copyGambits(list, 8)).toEqual([
      list[0],
      { when: always, then: { type: "dodge" } },
      list[2],
      { when: always, then: { type: "guard" } },
      list[4],
    ]);
    const bad = [{ when: always, then: { type: "dodge", dashOnly: 1 } }];
    expect(copyGambits(bad, 8)).toBe("gambit 0: invalid action");
  });
});
