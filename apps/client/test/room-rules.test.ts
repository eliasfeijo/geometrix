import { parseBattleParams, type BattleParams } from "@geometrix/battle";
import { describe, expect, it } from "vitest";
import { KIT_SWITCHES } from "../src/lab/kit-switches.ts";
import {
  choicesWith,
  paramsFile,
  switchBlocked,
  switchesOf,
  withCountdown,
  withIdle,
  withReaction,
  withRoot,
  withSwitch,
  withWindup,
} from "../src/room/rules.ts";
import { PARAMS } from "./room-helpers.ts";

const valid = (p: BattleParams) => parseBattleParams(structuredClone(p));

describe("the rules panel (D20)", () => {
  it("turns each switch off and back into params the room takes", () => {
    for (const key of KIT_SWITCHES) {
      if (switchBlocked(PARAMS, PARAMS, key) !== null) continue;
      const was = switchesOf(PARAMS)[key];
      const flipped = valid(withSwitch(PARAMS, PARAMS, key, !was));
      expect(switchesOf(flipped)[key]).toBe(!was);
      if (switchBlocked(flipped, PARAMS, key) !== null) continue;
      const back = valid(withSwitch(flipped, PARAMS, key, was));
      expect(switchesOf(back)[key]).toBe(was);
    }
  });

  it("drops what needs a switch with it", () => {
    const noParry = valid(withSwitch(PARAMS, PARAMS, "parry", false));
    expect(switchesOf(noParry).riposte).toBe(false);
    expect(switchBlocked(noParry, PARAMS, "riposte")).toContain("pede");
    const noDodge = valid(withSwitch(PARAMS, PARAMS, "dodge", false));
    expect(switchesOf(noDodge).shadowStep).toBe(false);
  });

  it("gives the reflection back the room's number", () => {
    const off = withSwitch(PARAMS, PARAMS, "reflect", false);
    expect(off.kits.guard.reflectPermille).toBe(0);
    expect(
      withSwitch(off, PARAMS, "reflect", true).kits.guard.reflectPermille,
    ).toBe(PARAMS.kits.guard.reflectPermille);
  });

  it("cannot give the triangle a shot the room never had", () => {
    expect(switchesOf(PARAMS).triangleMelee).toBe(true);
    expect(switchBlocked(PARAMS, PARAMS, "triangleMelee")).not.toBeNull();
    const ranged = withSwitch(
      PARAMS,
      {
        ...PARAMS,
        dna: {
          ...PARAMS.dna,
          triangle: {
            ...PARAMS.dna.triangle,
            projectileCellsPerSecond: 12,
            range: 5,
          },
        },
      },
      "triangleMelee",
      false,
    );
    expect(ranged.dna.triangle).toMatchObject({
      projectileCellsPerSecond: 12,
      range: 5,
    });
  });

  it("sets the other numbers", () => {
    const next = valid(
      withReaction(
        withIdle(
          withCountdown(withRoot(withWindup(PARAMS, "square", 0), 100), 5000),
          45000,
        ),
        "hard",
        150,
      ),
    );
    expect(next.dna.square.windupMs).toBe(0);
    expect(next.kits.shadowStep.rootMs).toBe(100);
    expect(next.start.countdownMs).toBe(5000);
    expect(next.inactivity.timeoutMs).toBe(45000);
    expect(next.ai.hard.decisionMs).toBe(150);
    expect(choicesWith([15, 30], 20)).toEqual([15, 20, 30]);
  });

  it("reads only a params object from a file", () => {
    expect(paramsFile("[1]")).toBeNull();
    expect(paramsFile("nope")).toBeNull();
    expect(paramsFile('{"a":1}')).toEqual({ a: 1 });
  });
});
