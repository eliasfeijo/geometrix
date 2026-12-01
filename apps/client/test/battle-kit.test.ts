import {
  barTicks,
  battleView,
  createBattle,
  parseBattleParams,
} from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import { kitSigns, windupLeft, opportunityLeft } from "../src/battle/kit.ts";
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
    // The lance is deprecated (R20): "all on" leaves it off.
    expect(on.kits.lance.enabled).toBe(0);
    const lance = { ...allKits(true), lance: true };
    expect(switchedParams(LAB_PARAMS, lance).kits.lance.enabled).toBe(1);
    expect(matchupOf(setup, "pedras", lance)).toMatch(
      / · kits \+ lança ▲ \(obsoleta\)$/,
    );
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

  test("the arcane duelist's switches and wind-ups go to the params", () => {
    const on = switchedParams(LAB_PARAMS, {
      ...allKits(true),
      windupMs: { square: 450, triangle: 250 },
    });
    expect(on.kits.parry.enabled).toBe(1);
    expect(on.kits.riposte.enabled).toBe(1);
    expect(on.kits.guard.blocksMelee).toBe(1);
    expect(on.dna.triangle).toMatchObject({
      projectileCellsPerSecond: 0,
      range: 1,
      windupMs: 250,
    });
    expect(on.dna.square.windupMs).toBe(450);
    expect(parseBattleParams(on)).toEqual(on);
    // The Shadow Step's root (R23): the params' own unless the lab sets it.
    expect(on.kits.shadowStep.rootMs).toBe(LAB_PARAMS.kits.shadowStep.rootMs);
    const root = switchedParams(LAB_PARAMS, { ...allKits(true), rootMs: 100 });
    expect(root.kits.shadowStep.rootMs).toBe(100);
    expect(parseBattleParams(root)).toEqual(root);
    const off = switchedParams(LAB_PARAMS, allKits(false));
    expect(off.kits.parry.enabled).toBe(0);
    expect(off.kits.riposte.enabled).toBe(0);
    expect(off.kits.guard.blocksMelee).toBe(0);
    expect(off.dna.triangle).toEqual(LAB_PARAMS.dna.triangle);
    expect(off.dna.square).toEqual(LAB_PARAMS.dna.square);
  });

  test("the Shadow Step needs the dodge; the backstab has its own box (F4)", () => {
    const on = switchedParams(LAB_PARAMS, allKits(true));
    expect(on.kits.shadowStep.enabled).toBe(1);
    expect(on.backstab.enabled).toBe(1);
    expect(parseBattleParams(on)).toEqual(on);
    const noDodge = switchedParams(LAB_PARAMS, {
      ...allKits(true),
      dodge: false,
    });
    expect(noDodge.kits.shadowStep.enabled).toBe(0);
    expect(parseBattleParams(noDodge)).toEqual(noDodge);
    const off = switchedParams(LAB_PARAMS, allKits(false));
    expect(off.kits.shadowStep.enabled).toBe(0);
    expect(off.backstab.enabled).toBe(0);
  });

  test("the Riposte needs the Parry (F3)", () => {
    const noParry = { ...allKits(true), parry: false };
    expect(switchedParams(LAB_PARAMS, noParry).kits.riposte.enabled).toBe(0);
    const noRiposte = { ...allKits(true), riposte: false };
    const params = switchedParams(LAB_PARAMS, noRiposte);
    expect(params.kits).toMatchObject({
      parry: { enabled: 1 },
      riposte: { enabled: 0 },
    });
    expect(parseBattleParams(params)).toEqual(params);
    expect(matchupOf(setup, "pedras", noRiposte)).toMatch(/ · sem riposta ▲$/);
  });

  test("the lab opens with the triangle's 250 ms and the square's none", () => {
    const { kits } = defaultDraft();
    expect(kits.windupMs).toEqual({ square: 0, triangle: 250 });
    expect(matchupOf(setup, "pedras", kits)).toMatch(
      / · kits · preparo ▲ 250 ms$/,
    );
  });

  test("a session saved before the K+ switches counts them off", () => {
    const old = {
      dodge: true,
      strike: true,
      guard: true,
      lance: true,
      fan: true,
      reflect: true,
    } as unknown as ReturnType<typeof allKits>;
    const params = switchedParams(LAB_PARAMS, old);
    expect(params.kits.parry.enabled).toBe(0);
    expect(params.kits.riposte.enabled).toBe(0);
    expect(params.dna.triangle).toEqual(LAB_PARAMS.dna.triangle);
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

describe("the Riposte opportunity window (arcane duelist spec B-50)", () => {
  const riposteParams = {
    ...params,
    kits: {
      ...params.kits,
      riposte: { ...params.kits.riposte, windowMs: 1000 },
    },
  };
  const withOpportunity = (
    expiresTick: number,
    kind: "melee" | "projectile" = "melee",
  ) => ({
    ...square!,
    kit: {
      ...square!.kit,
      opportunity:
        kind === "melee"
          ? { kind: "melee" as const, target: 2, expiresTick }
          : {
              kind: "projectile" as const,
              dir: "right" as const,
              damage: 20,
              expiresTick,
            },
    },
  });

  test("the ticks a press can still use, over the window", () => {
    // Opened at tick 9, discarded at the start of 29: a press at 10 … 28.
    expect(opportunityLeft(withOpportunity(29), 10, riposteParams)).toBe(
      19 / 20,
    );
    expect(opportunityLeft(withOpportunity(29), 28, riposteParams)).toBe(
      1 / 20,
    );
    expect(
      opportunityLeft(withOpportunity(29, "projectile"), 28, riposteParams),
    ).toBe(1 / 20);
  });

  test("a Shadow Step counts over its own window", () => {
    const stepParams = {
      ...riposteParams,
      kits: {
        ...riposteParams.kits,
        shadowStep: { ...params.kits.shadowStep, windowMs: 500 },
      },
    };
    const step = {
      ...square!,
      kit: {
        ...square!.kit,
        opportunity: {
          kind: "shadowStep" as const,
          target: 2,
          expiresTick: 20,
          landing: null,
        },
      },
    };
    expect(opportunityLeft(step, 11, stepParams)).toBe(9 / 10);
  });

  test("nothing to draw with no opportunity", () => {
    expect(opportunityLeft(square!, 10, riposteParams)).toBe(0);
  });
});
