// The DNA kits (M2 kits spec sections 3 and 5; plan sections 5, 12): stage 3a
// of the tick, after the turn and before the attack. Every rule branches on
// the participant's skill, never on its DNA (plan P11).
//
// With the main skill on, a held Space (the intent's attack) is a hold and
// the release decides (P1): within the tap window it is the basic attack, the
// latch; past it, the skill, with the bar's ticks in `kit.released`. The
// page and the AI only say "down" and "up": the battle counts the ticks, so
// latency does not change the rule. With the skill off, Space is the attack
// it always was (B-1).

import type { Dir } from "./arena.ts";
import { emit, participantRef, type BattleEventLog } from "./events.ts";
import { msToTicks, type BattleParams, type Skill } from "./params.ts";
import { parryOn, pressParry, pruneAttempts } from "./parry.ts";
import { pressRiposte } from "./riposte.ts";
import {
  carryTotal,
  restartEscape,
  type BattleState,
  type Participant,
} from "./state.ts";

export function skillEnabled(params: BattleParams, skill: Skill): boolean {
  return params.kits[skill].enabled === 1;
}

/** The skill's bar, full, in ticks. */
export function barTicks(params: BattleParams, skill: Skill): number {
  return msToTicks(params, params.kits[skill].barMs);
}

/**
 * A value on the bar (plan section 3): linear in the ticks held, floored,
 * from `tap` with none to `full` with a full bar.
 */
export function byBar(
  tap: number,
  full: number,
  held: number,
  bar: number,
): number {
  return tap + Math.floor(((full - tap) * Math.min(held, bar)) / bar);
}

/** The longest charge, in ticks walked while holding (spec D5). */
export function chargeMaxTicks(params: BattleParams): number {
  return msToTicks(params, params.kits.strike.chargeMaxMs);
}

/** Whether the square's charge is the straight one (arcane duelist R25). */
export function straightCharge(params: BattleParams): boolean {
  return params.kits.strike.straight === 1;
}

/**
 * Whether a walking step of `participant` charges (spec SQ-3). The straight
 * charge has no time limit (arcane duelist B-58b).
 */
export function canCharge(
  params: BattleParams,
  participant: Participant,
): boolean {
  const { skill, held, charged } = participant.kit;
  return (
    skill === "strike" &&
    skillEnabled(params, skill) &&
    held > 0 &&
    (straightCharge(params) || charged < chargeMaxTicks(params))
  );
}

/**
 * The charge's speed, in per mille (spec SQ-3): from none with an empty bar to
 * the params' maximum with a full one. The straight charge speeds up with the
 * ticks run instead (arcane duelist B-58b).
 */
export function chargePermille(
  params: BattleParams,
  kit: { held: number; charged: number },
): number {
  const { strike } = params.kits;
  if (straightCharge(params)) {
    const ramp = msToTicks(params, strike.straightRampMs);
    return byBar(1000, strike.straightSpeedPermille, kit.charged, ramp);
  }
  const bar = barTicks(params, "strike");
  return byBar(1000, strike.chargeSpeedPermille, kit.held, bar);
}

/**
 * A straight charge ends with no blow (arcane duelist B-58d): the attack's
 * cooldown starts, and the bar fills again once it is over. Before stage 3b
 * counts a tick down, `early` adds that tick back.
 */
export function endCharge(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
  reason: "release" | "bump" | "stun" | "root",
  early = false,
): void {
  const { kit } = participant;
  if (kit.chargeDir === null) return;
  kit.chargeDir = null;
  kit.held = 0;
  kit.charged = 0;
  kit.spent = true;
  const { cooldownMs } = state.params.dna[participant.dna];
  participant.cooldownTicks =
    msToTicks(state.params, cooldownMs) + (early ? 1 : 0);
  emit(log, {
    type: "chargeEnded",
    participant: participantRef(participant),
    reason,
  });
}

/**
 * Whether the bar fills this tick: the strike goes by the attack's cooldown
 * (D5), which stage 3 counts down after this stage; the others by their own.
 */
function barReady(participant: Participant): boolean {
  return participant.kit.skill === "strike"
    ? participant.cooldownTicks <= 1
    : participant.kit.skillCooldownTicks === 0;
}

/**
 * What a blow of `participant` does: with the strike on, damage and stun by
 * the bar released this tick, a tap's values with none (spec SQ-2), and with
 * enough of it a guard broken (SQ-6); else `damage` alone.
 */
export function blow(
  params: BattleParams,
  participant: Participant,
  damage: number,
): { damage: number; stunTicks: number; breakGuard?: true } {
  const { skill, released } = participant.kit;
  if (skill !== "strike" || !skillEnabled(params, skill)) {
    return { damage, stunTicks: 0 };
  }
  const { fullDamagePermille, tapStunMs, fullStunMs, breakGuardPermille } =
    params.kits.strike;
  const bar = barTicks(params, skill);
  const held = released ?? 0;
  const breaks = held * 1000 >= breakGuardPermille * bar;
  return {
    ...(breaks && { breakGuard: true as const }),
    damage: byBar(
      damage,
      Math.floor((damage * fullDamagePermille) / 1000),
      held,
      bar,
    ),
    stunTicks: byBar(
      msToTicks(params, tapStunMs),
      msToTicks(params, fullStunMs),
      held,
      bar,
    ),
  };
}

/**
 * A raised guard comes down, however it does (kits spec TR-4): released, full,
 * broken or dodged out of, its cooldown starts.
 */
export function dropGuard(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
): void {
  const { kit } = participant;
  if (!kit.guard) return;
  kit.guard = false;
  kit.skillCooldownTicks = msToTicks(
    state.params,
    state.params.kits.guard.cooldownMs,
  );
  emit(log, {
    type: "guard",
    participant: participantRef(participant),
    up: false,
  });
}

/**
 * The guard on a held tick (spec TR-1, plan P7): up once the hold passes the
 * tap window with the bar filling, down when the bar is full. A Space still
 * held fills the bar again after the cooldown (D9).
 */
function holdGuard(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
  tapTicks: number,
): void {
  const { kit } = participant;
  if (kit.held >= barTicks(state.params, "guard")) {
    dropGuard(state, log, participant);
    kit.held = 0;
    return;
  }
  if (kit.guard || kit.held === 0 || kit.pressed <= tapTicks) return;
  if (kit.dash !== null) return;
  kit.guard = true;
  emit(log, {
    type: "guard",
    participant: participantRef(participant),
    up: true,
  });
}

/** Lets go of whatever the hold built, e.g. when the controller changes. */
export function resetHold(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
): void {
  dropGuard(state, log, participant);
  participant.kit.pressed = 0;
  participant.kit.held = 0;
  participant.kit.charged = 0;
  participant.kit.chargeDir = null;
  participant.kit.spent = false;
  participant.kit.parryPress = false;
  participant.kit.letGo = false;
}

/**
 * A wind-up comes to nothing (arcane duelist spec B-8): no blow, and the
 * attack's cooldown stays spent.
 */
export function cancelWindup(
  log: BattleEventLog,
  participant: Participant,
  reason: "dodge" | "stun" | "death" | "parry" | "riposte",
): void {
  const { windup } = participant.kit;
  if (windup === null) return;
  participant.kit.windup = null;
  emit(log, {
    type: "windupCancelled",
    participant: participantRef(participant),
    id: windup.id,
    reason,
  });
}

/**
 * A Parry or a Riposte of `participant` stops its own pending wind-up (arcane
 * duelist spec R9, R21), but never a blow landing this tick: impacts in one
 * tick are simultaneous, whatever the participants' ids (R24).
 */
export function cancelPendingWindup(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
  reason: "parry" | "riposte",
): void {
  const { windup } = participant.kit;
  if (windup === null || windup.impactTick <= state.tick) return;
  cancelWindup(log, participant, reason);
}

/**
 * The dodge (spec DG-1): the dash starts, to be moved by stage 4, and the
 * cooldown with it, stretched by the load up to the params' maximum with a
 * full bag (DG-5). It has priority (DG-3): the bar and the charge go back to
 * nothing and the guard drops. A Space still held starts over (owner,
 * 2026-11-28). It cancels a wind-up (arcane duelist spec B-8).
 */
export function startDash(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
  dir: Dir,
): void {
  const { kit } = participant;
  cancelWindup(log, participant, "dodge");
  kit.dash = { dir, cellsLeft: state.params.kits.dodge.cells };
  // Its cooldown outlasts a Shadow Step's window (arcane duelist B-37).
  if (kit.opportunity?.kind === "shadowStep") kit.opportunity = null;
  startDodgeCooldown(state, log, participant);
  emit(log, { type: "dodge", participant: participantRef(participant), dir });
}

/**
 * What every dodge does to the kit, the dash's and the Shadow Step's (arcane
 * duelist spec B-38): the cooldown, stretched by the load (DG-5); the bar and
 * the charge back to nothing, and the guard down (DG-3).
 */
export function startDodgeCooldown(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
): void {
  const { cooldownMs, fullLoadCooldownPermille } = state.params.kits.dodge;
  const { kit } = participant;
  restartEscape(participant);
  const stretch = byBar(
    1000,
    fullLoadCooldownPermille,
    carryTotal(participant.carry),
    participant.capacity,
  );
  const base = msToTicks(state.params, cooldownMs[participant.dna]);
  kit.dodgeCooldownTicks = Math.floor((base * stretch) / 1000);
  kit.held = 0;
  kit.charged = 0;
  kit.chargeDir = null;
  dropGuard(state, log, participant);
}

/**
 * Start of the tick: a dash that made its last move in the previous one is
 * over. Kept until now, it covers that whole tick (plan P4) and the view
 * after it.
 */
export function endDashes(state: BattleState): void {
  for (const { kit } of state.participants) {
    if (kit.dash?.cellsLeft === 0) kit.dash = null;
  }
}

/**
 * What a press does besides the tap and the hold (arcane duelist spec B-45):
 * a Riposte if the slot holds a valid one, else a Parry attempt. Returns
 * whether it took the tap.
 */
function pressTaken(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
): boolean {
  if (pressRiposte(state, participant)) return true;
  return parryOn(state, participant) && pressParry(state, log, participant);
}

/**
 * The end of a hold, Space up (kits spec P1): within the tap window, or with
 * nothing built in a cooldown, a tap arms the latch, unless its press was
 * taken (B-16); past it, the skill goes out with the bar. A hold the charge's
 * collision spent is already over (owner, 2026-11-28). Returns whether it
 * armed the latch.
 */
function letGoOf(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
  tapTicks: number,
): boolean {
  const { kit, intent } = participant;
  let tapped = false;
  // Space up on a running straight charge ends it with no blow (B-58d).
  endCharge(state, log, participant, "release", true);
  if (!kit.spent) {
    if (kit.pressed <= tapTicks || kit.held === 0) {
      tapped = !kit.parryPress;
      if (tapped) intent.attackLatch = true;
    } else kit.released = kit.held;
  }
  resetHold(state, log, participant);
  return tapped;
}

/**
 * Stage 3a: the cooldowns, the press, the hold and the release. The press
 * (arcane duelist spec B-11) is the tick Space goes down: `pressed` leaving
 * 0, or an `attackOnce` with Space up (`kit.press`). It takes a live Riposte
 * (riposte.ts) or else, with the Parry on, makes an attempt (parry.ts); a
 * Riposte or a live attempt spends the tap (B-16, B-45): a press shorter than
 * a tick fires nothing, and a hold released as a tap neither, while a longer
 * hold still raises the guard. A release and a press inside one tick are two
 * events (R19): the hold Space left (`kit.letGo`) ends first, its tap or its
 * skill going out, and then the new press counts, with its own attempt.
 */
export function stepKits(state: BattleState, log: BattleEventLog): void {
  const { params } = state;
  const tapTicks = msToTicks(params, params.kits.tapMs);
  pruneAttempts(state);
  for (const participant of state.participants) {
    const { kit, intent } = participant;
    if (kit.skillCooldownTicks > 0) kit.skillCooldownTicks -= 1;
    if (kit.dodgeCooldownTicks > 0) kit.dodgeCooldownTicks -= 1;
    kit.released = null;
    const letGo = kit.letGo && kit.pressed > 0;
    kit.letGo = false;
    if (!skillEnabled(params, kit.skill)) {
      kit.press = false;
      continue;
    }
    const tapped = letGo && letGoOf(state, log, participant, tapTicks);
    const press = kit.press || (intent.attack && kit.pressed === 0);
    kit.press = false;
    // Space down, held or let go is the creep acting.
    if (press || intent.attack || kit.pressed > 0) restartEscape(participant);
    if (press && pressTaken(state, log, participant)) {
      if (intent.attack) kit.parryPress = true;
      else if (!tapped) intent.attackLatch = false;
    }
    if (intent.attack) {
      // The press armed the latch (a tap within one tick); while Space is
      // down it is a hold, and only the release says which. A tap the
      // release of this tick armed still goes out (R19).
      if (!tapped) intent.attackLatch = false;
      kit.pressed += 1;
      if (barReady(participant)) {
        kit.held = Math.min(kit.held + 1, barTicks(params, kit.skill));
        kit.spent = false;
      }
      if (kit.skill === "guard") {
        holdGuard(state, log, participant, tapTicks);
      }
      continue;
    }
    if (kit.pressed === 0) continue;
    letGoOf(state, log, participant, tapTicks);
  }
}
