// What the screens read of a creep's kit (M2 kits spec D17, U-2): its DNA's
// skill, the bar's fill and the cooldowns, for the arena's signs and the
// dominated creep's panel.

import {
  barTicks,
  msToTicks,
  SKILL_OF,
  skillEnabled,
  type BattleParams,
  type Skill,
  type ViewParticipant,
} from "@geometrix/battle";

export type KitSigns = {
  skill: Skill;
  /** The skill's switch: off, there is no bar to draw. */
  skillOn: boolean;
  /** The bar's fill, 0 to 1. */
  bar: number;
  /**
   * Ticks until the skill is ready: the attack's cooldown for the square's
   * strike, the skill's own for the guard and the fan.
   */
  skillCooldownTicks: number;
  dodgeOn: boolean;
  dodgeCooldownTicks: number;
};

export function kitSigns(p: ViewParticipant, params: BattleParams): KitSigns {
  const skill = SKILL_OF[p.dna];
  const skillOn = skillEnabled(params, skill);
  return {
    skill,
    skillOn,
    bar: skillOn ? Math.min(1, p.kit.held / barTicks(params, skill)) : 0,
    skillCooldownTicks:
      skill === "strike" ? p.cooldownTicks : p.kit.skillCooldownTicks,
    dodgeOn: params.kits.dodge.enabled === 1,
    dodgeCooldownTicks: p.kit.dodgeCooldownTicks,
  };
}

/**
 * How much of a wind-up is still to go when the view of `tick` is drawn
 * (arcane duelist spec B-7): 1 on the first view after it started, down to
 * one tick's share on the last one before it lands; 0 with none.
 */
export function windupLeft(
  p: ViewParticipant,
  tick: number,
  params: BattleParams,
): number {
  const { windup } = p.kit;
  if (windup === null) return 0;
  const total = msToTicks(params, params.dna[p.dna].windupMs);
  if (total === 0) return 0;
  return Math.min(1, Math.max(0, (windup.impactTick - tick + 1) / total));
}

/**
 * The share of the follow-up's window still usable when the view of `tick`
 * is drawn (arcane duelist spec B-50): the ticks `tick` to `expiresTick − 1`
 * over the window (the Riposte's, or the Shadow Step's), so 19/20 on the
 * first view after a 20-tick window opened (its own tick is over), one
 * tick's share on the last; 0 with none.
 */
export function opportunityLeft(
  p: ViewParticipant,
  tick: number,
  params: BattleParams,
): number {
  const { opportunity } = p.kit;
  if (opportunity === null) return 0;
  const { windowMs } =
    opportunity.kind === "shadowStep"
      ? params.kits.shadowStep
      : opportunity.kind === "shadowStrike"
        ? { windowMs: params.kits.shadowStep.strikeWindowMs }
        : params.kits.riposte;
  const total = msToTicks(params, windowMs);
  if (total === 0) return 0;
  return Math.min(1, Math.max(0, (opportunity.expiresTick - tick) / total));
}
