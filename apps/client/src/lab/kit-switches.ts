// The lab's kit switches (M2 kits spec U-3, D24, plan P10): one per kit, the
// lance and the reflection too, applied to the params the worker gets for a
// battle, so the exported log keeps them. Every kit starts on in the lab
// (spec section 6); params/battle.json keeps them off until K1.

import type { BattleParams } from "@geometrix/battle";

export const KIT_SWITCHES = [
  "dodge",
  "strike",
  "guard",
  "lance",
  "fan",
  "reflect",
] as const;
export type KitSwitch = (typeof KIT_SWITCHES)[number];
export type KitSwitches = Record<KitSwitch, boolean>;

export const KIT_SWITCH_LABELS: Record<KitSwitch, string> = {
  dodge: "esquiva",
  strike: "golpe e investida ■",
  guard: "guarda ▲",
  lance: "lança ▲",
  fan: "leque ●",
  reflect: "reflexo ▲",
};

export function allKits(on: boolean): KitSwitches {
  return {
    dodge: on,
    strike: on,
    guard: on,
    lance: on,
    fan: on,
    reflect: on,
  };
}

/**
 * `params` with the switches applied. The reflection has no switch of its own
 * in the params: off, the guard reflects 0‰, which only blocks.
 */
export function switchedParams(
  params: BattleParams,
  switches: KitSwitches,
): BattleParams {
  const { kits } = params;
  const enabled = (key: KitSwitch) => (switches[key] ? 1 : 0);
  return {
    ...params,
    kits: {
      ...kits,
      dodge: { ...kits.dodge, enabled: enabled("dodge") },
      strike: { ...kits.strike, enabled: enabled("strike") },
      guard: {
        ...kits.guard,
        enabled: enabled("guard"),
        reflectPermille: switches.reflect ? kits.guard.reflectPermille : 0,
      },
      lance: { ...kits.lance, enabled: enabled("lance") },
      fan: { ...kits.fan, enabled: enabled("fan") },
    },
  };
}

/** The switches in a few words, for the session's matchup. */
export function switchesText(switches: KitSwitches): string {
  const off = KIT_SWITCHES.filter((key) => !switches[key]);
  if (off.length === 0) return "kits";
  if (off.length === KIT_SWITCHES.length) return "sem kits";
  return `sem ${off.map((key) => KIT_SWITCH_LABELS[key]).join(", ")}`;
}
