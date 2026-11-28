import { barTicks, battleView, createBattle } from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import { kitSigns } from "../src/battle/kit.ts";
import { LAB_ARENAS, LAB_KITS, LAB_PARAMS } from "../src/lab/assets.ts";
import { defaultDraft, setupOf } from "../src/lab/draft.ts";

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
    const p = { ...circle!, kit: { ...circle!.kit, held: 5 } };
    expect(kitSigns(p, LAB_PARAMS)).toMatchObject({ skillOn: false, bar: 0 });
  });
});
