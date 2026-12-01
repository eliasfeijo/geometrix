// The triangle's Ripostes (arcane duelist spec sections 5.4, 5.5, 5.8; plan
// sections 4 and 5): a Parry opens one follow-up in the slot, a press while it
// is live takes it, and stage 3b carries it out (combat.ts).

import { clearLine } from "./arena.ts";
import { blowReach } from "./combat.ts";
import { parryOn } from "./parry.ts";
import { msToTicks } from "./params.ts";
import type {
  BattleState,
  CapturedShot,
  Participant,
  Projectile,
} from "./state.ts";
import { findParticipant } from "./state.ts";

/** Whether `participant`'s Parries open Ripostes: the switch, over the Parry. */
export function riposteOn(
  state: BattleState,
  participant: Participant,
): boolean {
  return state.params.kits.riposte.enabled === 1 && parryOn(state, participant);
}

/** The tick an opportunity opened now is discarded at (spec section 5.0). */
function expiry(state: BattleState): number {
  return (
    state.tick + msToTicks(state.params, state.params.kits.riposte.windowMs)
  );
}

/**
 * A melee Parry of `participant` against `attacker` (B-18): the melee Riposte
 * opens, in place of whatever the slot held. A triangle whose basic attack is
 * a shot has no melee blow to riposte with.
 */
export function openMeleeRiposte(
  state: BattleState,
  participant: Participant,
  attacker: number,
): void {
  if (!riposteOn(state, participant)) return;
  if (blowReach(state.params, participant) === null) return;
  participant.kit.opportunity = {
    kind: "melee",
    target: attacker,
    expiresTick: expiry(state),
  };
}

/**
 * The shot `participant` parried goes into its slot (B-23), in place of
 * whatever it held. Returns it, or null with the Riposte off, where the shot
 * just ends.
 */
export function captureShot(
  state: BattleState,
  participant: Participant,
  projectile: Projectile,
): CapturedShot | null {
  if (!riposteOn(state, participant)) return null;
  const { owner, side, damage, cellsPerSecond, range, dir } = projectile;
  const shot = { owner, side, damage, cellsPerSecond, range, dir };
  participant.kit.opportunity = {
    kind: "projectile",
    shot,
    expiresTick: expiry(state),
  };
  return shot;
}

/**
 * The melee Riposte's target, or null (B-19, B-22): still an enemy in the
 * arena, on the clear line in front within the basic attack's reach.
 */
export function riposteTarget(
  state: BattleState,
  participant: Participant,
  id: number,
): Participant | null {
  const target = findParticipant(state, id);
  if (target === undefined || target.side === participant.side) return null;
  const reach = blowReach(state.params, participant);
  if (reach === null) return null;
  const { arena } = state;
  const line = clearLine(arena, participant.cell, participant.facing, reach);
  return line.includes(target.cell) ? target : null;
}

/**
 * A press of `participant` against its slot (B-45): a live, valid follow-up
 * is taken, to be carried out this tick (R10), and consumed whether it hits
 * or not (B-21). An invalid one is discarded, and the press goes on (B-22).
 * Returns whether the press was taken.
 */
export function pressRiposte(
  state: BattleState,
  participant: Participant,
): boolean {
  const { kit } = participant;
  const { opportunity } = kit;
  if (opportunity === null) return false;
  // A Shadow Step is the dodge's, not the press's (B-45, B-47).
  if (opportunity.kind === "shadowStep") return false;
  if (opportunity.kind !== "shadowStrike" && !riposteOn(state, participant)) {
    return false;
  }
  kit.opportunity = null;
  if (
    opportunity.kind === "melee" &&
    riposteTarget(state, participant, opportunity.target) === null
  ) {
    return false;
  }
  // The blow after a Shadow Step needs no target: it strikes in front.
  kit.riposting = opportunity;
  return true;
}

/**
 * Start of the tick: the opportunities whose window is over are discarded,
 * before any command, a captured shot with them (spec section 5.0).
 */
export function expireOpportunities(state: BattleState): void {
  for (const { kit } of state.participants) {
    if (kit.opportunity !== null && kit.opportunity.expiresTick <= state.tick) {
      kit.opportunity = null;
    }
  }
}
