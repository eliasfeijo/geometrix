import {
  barTicks,
  battleView,
  createBattle,
  parseBattleParams,
} from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import { kitSigns, windupLeft } from "../src/battle/kit.ts";
import { LAB_ARENAS, LAB_KITS, LAB_PARAMS } from "../src/lab/assets.ts";
import { defaultDraft, setupOf } from "../src/lab/draft.ts";
import { allKits, switchedParams } from "../src/lab/kit-switches.ts";
import { matchupOf } from "../src/lab/session.ts";

const params = {
  ...LAB_PARAMS,
  kits: {
    ...LAB_PARAMS.kits,
    dodge: { ...LAB_PARAMS.kits.dodge, enabled: 1 },
    strike: { ...LAB_PARAMS.kits.strike, enabled: 1 },
  },
};
const setup = setupOf(defaultDraft(), LAB_KITS, LAB_ARENAS.pedras);
const [square, circle] = battleView(createBattle(setup, params)).participants;

describe("the kit's signs (kits spec D17)", () => {
  test("the bar fills by the ticks held, up to full", () => {
    const bar = barTicks(params, "strike");
    const held = (n: number) =>
      kitSigns({ ...square!, kit: { ...square!.kit, held: n } }, params).bar;
    expect(held(0)).toBe(0);
    expect(held(bar / 2)).toBe(0.5);
    expect(held(bar + 3)).toBe(1);
  });

  test("the square waits for its attack, the others for their skill", () => {
    const p = {
      ...square!,
      cooldownTicks: 7,
      kit: { ...square!.kit, skillCooldownTicks: 9 },
    };
    expect(kitSigns(p, params).skillCooldownTicks).toBe(7);
    expect(kitSigns({ ...p, dna: "circle" }, params).skillCooldownTicks).toBe(
      9,
    );
  });

  test("a skill switched off has no bar", () => {
    const paramsOff = switchedParams(LAB_PARAMS, {
      ...allKits(true),
      fan: false,
    });
    const p = { ...circle!, kit: { ...circle!.kit, held: 5 } };
    expect(kitSigns(p, paramsOff)).toMatchObject({ skillOn: false, bar: 0 });
  });
});

describe("the lab's kit switches (kits spec U-3, D24)", () => {
  test("each switch goes to its params; no reflection is 0 per mille", () => {
    const on = switchedParams(LAB_PARAMS, allKits(true));
    expect(on.kits.lance.enabled).toBe(1);
    expect(on.kits.guard.reflectPermille).toBe(
      LAB_PARAMS.kits.guard.reflectPermille,
    );
    const off = switchedParams(LAB_PARAMS, {
      ...allKits(true),
      fan: false,
      reflect: false,
    });
    expect(off.kits.fan.enabled).toBe(0);
    expect(off.kits.guard).toMatchObject({ enabled: 1, reflectPermille: 0 });
    // What the form builds is what the CLI accepts.
    expect(parseBattleParams(off)).toEqual(off);
  });

  test("battles with and without kits count apart in the session", () => {
    expect(matchupOf(setup, "pedras", allKits(true))).toMatch(/ · kits$/);
    expect(matchupOf(setup, "pedras", allKits(false))).toMatch(/ · sem kits$/);
  });
});

describe("the wind-up's countdown (arcane duelist spec B-7)", () => {
  const wound = paramsWith450();
  function paramsWith450() {
    return {
      ...params,
      dna: { ...params.dna, square: { ...params.dna.square, windupMs: 450 } },
    };
  }
  const winding = (impactTick: number) => ({
    ...square!,
    kit: {
      ...square!.kit,
      windup: { id: 9, dir: "right" as const, impactTick, cells: [] },
    },
  });

  test("full on the first view, one tick's share on the last", () => {
    // Started at tick 10, it lands at 19: the first view is tick 11.
    expect(windupLeft(winding(19), 11, wound)).toBe(1);
    expect(windupLeft(winding(19), 19, wound)).toBeCloseTo(1 / 9);
  });

  test("nothing to draw with no wind-up", () => {
    expect(windupLeft(square!, 11, wound)).toBe(0);
  });
});
