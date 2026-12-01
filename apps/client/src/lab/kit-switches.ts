// The lab's kit switches (M2 kits spec U-3, D24, plan P10): one per kit, the
// lance and the reflection too, applied to the params the worker gets for a
// battle, so the exported log keeps them. Every kit starts on in the lab
// (spec section 6); params/battle.json keeps them off until K1.
//
// The arcane duelist's (spec section 6, plan section 9 F2): the Parry, the
// guard's melee block, the triangle's melee basic (params/battle.json keeps
// its shot until F6) and the melee wind-up of the square and the triangle,
// for checkpoint AD1. The Riposte (F3), which needs the Parry. The Shadow
// Step (F4), which needs the dodge, and the backstab, a global rule with a
// box of its own, for checkpoint AD2. The square's straight charge (F5, spec
// R25), for checkpoint AD3.
//
// The lance is deprecated (arcane duelist spec R20): its box stays, but "all
// on" leaves it off, and the matchup only names it when it is on.

import type { BattleParams } from "@geometrix/battle";

export const KIT_SWITCHES = [
  "dodge",
  "strike",
  "guard",
  "lance",
  "fan",
  "reflect",
  "parry",
  "riposte",
  "shadowStep",
  "backstab",
  "blockMelee",
  "triangleMelee",
  "straightCharge",
] as const;
export type KitSwitch = (typeof KIT_SWITCHES)[number];

/** The DNAs whose melee blow the lab winds up (arcane duelist spec R2). */
export const WINDUP_DNAS = ["square", "triangle"] as const;
export type WindupDna = (typeof WINDUP_DNAS)[number];

/**
 * The switches, and the wind-up of each melee DNA in ms when the lab sets
 * it (absent: the params' own). A session saved before a switch existed
 * lacks it: off.
 */
export type KitSwitches = Record<KitSwitch, boolean> & {
  windupMs?: Partial<Record<WindupDna, number>>;
  /** The Shadow Step's root in ms (R23), when the lab sets it. */
  rootMs?: number;
};

/** A switch that does nothing without another (params' checkKits). */
export const KIT_SWITCH_NEEDS: Partial<Record<KitSwitch, KitSwitch>> = {
  riposte: "parry",
  shadowStep: "dodge",
};

export const KIT_SWITCH_LABELS: Record<KitSwitch, string> = {
  dodge: "esquiva",
  strike: "golpe e investida ■",
  guard: "guarda ▲",
  lance: "lança ▲ (obsoleta)",
  fan: "leque ●",
  reflect: "reflexo ▲",
  parry: "aparar ▲",
  riposte: "riposta ▲",
  shadowStep: "passo sombrio ▲",
  backstab: "golpe pelas costas",
  blockMelee: "guarda bloqueia corpo a corpo ▲",
  triangleMelee: "▲ corpo a corpo",
  straightCharge: "investida reta ■",
};

/** The wind-ups the form offers, in ms: multiples of the 50 ms tick. */
export const WINDUP_CHOICES = [
  0, 100, 150, 200, 250, 300, 350, 400, 450, 500,
] as const;

/** The roots the form offers for checkpoint AD2b, in ms (R23). */
export const ROOT_CHOICES = [0, 100, 150] as const;

/**
 * The lab's starting wind-ups (arcane duelist spec section 6): the square
 * instant (its 450 ms is the experiment), the triangle 250 ms.
 */
export const LAB_WINDUP_MS: Record<WindupDna, number> = {
  square: 0,
  triangle: 250,
};

/**
 * The triangle's melee basic (spec B-1, P1): its DNA's attack with no
 * projectile speed, on the cell in front.
 */
const TRIANGLE_MELEE = { projectileCellsPerSecond: 0, range: 1 } as const;

/** Switches of deprecated mechanics, never turned on by "all on" (R20). */
const DEPRECATED: readonly KitSwitch[] = ["lance"];

export function allKits(on: boolean): KitSwitches {
  return {
    dodge: on,
    strike: on,
    guard: on,
    lance: false,
    fan: on,
    reflect: on,
    parry: on,
    riposte: on,
    shadowStep: on,
    backstab: on,
    blockMelee: on,
    triangleMelee: on,
    straightCharge: on,
  };
}

/**
 * `params` with the switches applied. The reflection has no switch of its own
 * in the params: off, the guard reflects 0‰, which only blocks. The Riposte
 * needs the Parry and the Shadow Step the dodge: off with it, whatever its
 * own box says.
 */
export function switchedParams(
  params: BattleParams,
  switches: KitSwitches,
): BattleParams {
  const { kits, dna } = params;
  const enabled = (key: KitSwitch) => (switches[key] ? 1 : 0);
  const windup = (d: WindupDna) => ({
    ...dna[d],
    windupMs: switches.windupMs?.[d] ?? dna[d].windupMs,
  });
  return {
    ...params,
    dna: {
      ...dna,
      square: windup("square"),
      triangle: {
        ...windup("triangle"),
        ...(switches.triangleMelee === true && TRIANGLE_MELEE),
      },
    },
    kits: {
      ...kits,
      dodge: { ...kits.dodge, enabled: enabled("dodge") },
      strike: {
        ...kits.strike,
        enabled: enabled("strike"),
        straight: enabled("straightCharge"),
      },
      guard: {
        ...kits.guard,
        enabled: enabled("guard"),
        reflectPermille: switches.reflect ? kits.guard.reflectPermille : 0,
        blocksMelee: enabled("blockMelee"),
      },
      lance: { ...kits.lance, enabled: enabled("lance") },
      fan: { ...kits.fan, enabled: enabled("fan") },
      parry: { ...kits.parry, enabled: enabled("parry") },
      riposte: {
        ...kits.riposte,
        enabled: switches.parry === true && switches.riposte === true ? 1 : 0,
      },
      shadowStep: {
        ...kits.shadowStep,
        enabled:
          switches.dodge === true && switches.shadowStep === true ? 1 : 0,
        rootMs: switches.rootMs ?? kits.shadowStep.rootMs,
      },
    },
    backstab: { ...params.backstab, enabled: enabled("backstab") },
  };
}

/** The switches in a few words, for the session's matchup. */
export function switchesText(switches: KitSwitches): string {
  const current = KIT_SWITCHES.filter((key) => !DEPRECATED.includes(key));
  const off = current.filter((key) => switches[key] !== true);
  const old = DEPRECATED.filter((key) => switches[key] === true)
    .map((key) => ` + ${KIT_SWITCH_LABELS[key]}`)
    .join("");
  const kits =
    (off.length === 0
      ? "kits"
      : off.length === current.length
        ? "sem kits"
        : `sem ${off.map((key) => KIT_SWITCH_LABELS[key]).join(", ")}`) + old;
  const windups = WINDUP_DNAS.filter((d) => (switches.windupMs?.[d] ?? 0) > 0)
    .map((d) => `${d === "square" ? "■" : "▲"} ${switches.windupMs![d]} ms`)
    .join(" ");
  const root =
    switches.rootMs === undefined ? "" : ` · raiz ${switches.rootMs} ms`;
  return (windups === "" ? kits : `${kits} · preparo ${windups}`) + root;
}
