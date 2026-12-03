// The gambits presets (spec D15, G-3; plan section 9; kits spec D16): the
// shape says the role (pillar 6), and each uses its DNA's kit at its obvious
// moment; with a kit off its rule is impossible and passed over. They are what the lab and the CLI start a participant from;
// the setup carries the list itself, so changing a preset never changes how
// an exported log replays. The thresholds (250‰ to flee, an enemy within 4
// for the carrier, a square within 3 for the skirmisher to kite) are data of
// the rule, not params (spec section 6).

import { copyGambits, type Gambit } from "./gambits.ts";
import type { Dna } from "./params.ts";

export const PRESET_IDS = [
  "frontline",
  "marksman",
  "skirmisher",
  "carrier",
] as const;
export type PresetId = (typeof PRESET_IDS)[number];

const LOW_HP_PERMILLE = 250;

const fleeWhenLow: Gambit = {
  when: { type: "hpBelow", permille: LOW_HP_PERMILLE },
  then: { type: "flee" },
};

const dodge: Gambit = {
  when: { type: "projectileIncoming" },
  then: { type: "dodge" },
};

const nearest = { by: "nearest" } as const;

const PRESETS: Record<PresetId, readonly Gambit[]> = {
  /**
   * Linha de frente (square): cover the wounded ally, charge the enemy out of
   * reach, else hit the nearest.
   */
  frontline: [
    {
      when: { type: "allyHpBelow", permille: 500, cells: 4 },
      then: { type: "protect" },
    },
    { when: { type: "always" }, then: { type: "charge", target: nearest } },
    // The dash only: a square with no dash walks on, as it always did.
    {
      when: { type: "projectileIncoming" },
      then: { type: "dodge", dashOnly: true, moves: true },
    },
    {
      when: { type: "always" },
      then: { type: "dodge", toward: nearest },
    },
    {
      when: { type: "always" },
      then: { type: "attack", target: { by: "nearest" } },
    },
  ],
  /**
   * Atirador (circle): flee when low, dodge, fan the nearest, keep away,
   * shoot the weakest.
   */
  marksman: [
    fleeWhenLow,
    dodge,
    { when: { type: "always" }, then: { type: "fan", target: nearest } },
    {
      when: { type: "enemyWithin", cells: 3 },
      then: { type: "keepDistance", target: { by: "nearest" } },
    },
    {
      when: { type: "always" },
      then: { type: "attack", target: { by: "weakest" } },
    },
  ],
  /**
   * Escaramuçador (triangle): flee when low, riposte and parry (above every
   * rule that taps, so its own taps do not burn its one attempt, B-51), guard,
   * dodge, step behind a target it struck (after the dodge: a dodge it needs
   * is not spent there), kite the melee square that comes close (checkpoint
   * C12: it stood and took the square's blows), shoot the nearest. With the
   * Parry and the Shadow Step off the first three of these are passed over.
   */
  skirmisher: [
    fleeWhenLow,
    { when: { type: "always" }, then: { type: "riposte" } },
    { when: { type: "always" }, then: { type: "parry" } },
    { when: { type: "projectileIncoming" }, then: { type: "guard" } },
    dodge,
    { when: { type: "always" }, then: { type: "shadowStep" } },
    {
      when: { type: "enemyWithin", cells: 1, dna: "square" },
      then: { type: "dodge", away: { by: "dna", dna: "square" } },
    },
    {
      when: { type: "enemyWithin", cells: 3, dna: "square" },
      then: { type: "keepDistance", target: { by: "dna", dna: "square" } },
    },
    {
      when: { type: "always" },
      then: { type: "attack", target: { by: "nearest" } },
    },
  ],
  /**
   * Portador (any DNA): drop the bag with an enemy near (with nothing to drop
   * the rule passes), dash out of a shot's line (the dash only, so that without
   * it the carrier just runs; owner, kits F4), and run for the edge.
   */
  carrier: [
    { when: { type: "enemyWithin", cells: 4 }, then: { type: "drop" } },
    {
      when: { type: "projectileIncoming" },
      then: { type: "dodge", dashOnly: true },
    },
    { when: { type: "always" }, then: { type: "flee" } },
  ],
};

/** The lab's default preset of each DNA (spec G-3). */
export const DEFAULT_PRESETS: Record<Dna, PresetId> = {
  square: "frontline",
  circle: "marksman",
  triangle: "skirmisher",
};

/** A fresh copy of a preset's list, safe to hand to a setup or a command. */
export function presetGambits(id: PresetId): Gambit[] {
  const list = PRESETS[id];
  return copyGambits(list, list.length) as Gambit[];
}

/** The default list of a DNA: its preset (spec G-3). */
export function defaultGambits(dna: Dna): Gambit[] {
  return presetGambits(DEFAULT_PRESETS[dna]);
}
