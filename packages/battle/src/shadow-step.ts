// The triangle's Shadow Step (arcane duelist spec section 5.6; plan sections 4
// and 5): a basic melee hit or a Riposte that takes HP off a survivor, with the
// dodge ready, opens it in the slot (stage 6); a dodge towards that target
// within reach then places the triangle right behind it, facing where it
// faces (stage 1). It is a dodge with no dash: the dodge's cooldown, no
// invulnerability (R12).

import { isRock, neighbor, opposite, type Dir } from "./arena.ts";
import { emit, participantRef, type BattleEventLog } from "./events.ts";
import { cancelWindup, startDodgeCooldown } from "./kits.ts";
import { msToTicks } from "./params.ts";
import {
  findParticipant,
  type BattleState,
  type Participant,
} from "./state.ts";

/** Whether `participant` may Shadow Step: the switch and the dodge's (B-30). */
export function shadowStepOn(
  state: BattleState,
  participant: Participant,
): boolean {
  const { shadowStep, dodge } = state.params.kits;
  return (
    participant.kit.skill === "guard" &&
    shadowStep.enabled === 1 &&
    dodge.enabled === 1
  );
}

/**
 * Stage 6: `participant`'s qualifying hit on `target` took HP off and left it
 * alive (B-30, B-31). With the dodge ready now, the Shadow Step opens against
 * it, in place of whatever the slot held (B-32, B-50).
 */
export function openShadowStep(
  state: BattleState,
  participant: Participant,
  target: number,
): void {
  if (!shadowStepOn(state, participant)) return;
  if (participant.kit.dodgeCooldownTicks > 0) return;
  const { windowMs } = state.params.kits.shadowStep;
  participant.kit.opportunity = {
    kind: "shadowStep",
    target,
    expiresTick: state.tick + msToTicks(state.params, windowMs),
  };
}

/** Whether nobody but `except` stands on `cell`. */
function freeOfCreatures(
  state: BattleState,
  cell: number,
  except: Participant,
): boolean {
  return !state.participants.some((p) => p.cell === cell && p !== except);
}

/**
 * Where a dodge of `participant` towards `dir` Shadow Steps to, or null for a
 * normal dodge (B-33..B-36): the slot holds a live Shadow Step whose target
 * stands on that line within `rangeCells`, with no rock and no other creature
 * between them; `D`, the cell right behind the target, is inside the arena,
 * floor, and free of creatures, or the triangle's own cell.
 */
export function shadowStepCell(
  state: BattleState,
  participant: Participant,
  dir: Dir,
): { cell: number; target: Participant } | null {
  const { opportunity } = participant.kit;
  if (opportunity?.kind !== "shadowStep") return null;
  if (opportunity.expiresTick <= state.tick) return null;
  const target = findParticipant(state, opportunity.target);
  if (target === undefined) return null;
  const { arena } = state;
  const { rangeCells } = state.params.kits.shadowStep;
  let cell = participant.cell;
  let reached = false;
  for (let step = 0; step < rangeCells; step++) {
    cell = neighbor(arena, cell, dir);
    if (cell < 0 || isRock(arena, cell)) return null;
    if (cell === target.cell) {
      reached = true;
      break;
    }
    if (!freeOfCreatures(state, cell, participant)) return null;
  }
  if (!reached) return null;
  const behind = neighbor(arena, target.cell, opposite(target.facing));
  if (behind < 0 || isRock(arena, behind)) return null;
  if (!freeOfCreatures(state, behind, participant)) return null;
  return { cell: behind, target };
}

/**
 * Stage 1, a `dodge` command (B-33..B-38a): a Shadow Step when the slot and
 * the geometry allow it, carried out here; else false, and the caller dodges.
 * The step cancels a wind-up as any dodge, consumes the slot, starts the
 * dodge's cooldown, drops the guard and resets the hold, creates no dash, and
 * clears the walking intent, whose held key points through the target. The
 * slot then holds the instant blow for `strikeWindowMs` (owner, AD2).
 */
export function shadowStep(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
  dir: Dir,
): boolean {
  if (!shadowStepOn(state, participant)) return false;
  const destination = shadowStepCell(state, participant, dir);
  if (destination === null) return false;
  const { cell, target } = destination;
  const { kit } = participant;
  const from = participant.cell;
  cancelWindup(log, participant, "dodge");
  // A press in the next window is an instant blow (owner, AD2).
  const strike = msToTicks(
    state.params,
    state.params.kits.shadowStep.strikeWindowMs,
  );
  kit.opportunity =
    strike > 0
      ? { kind: "shadowStrike", expiresTick: state.tick + strike }
      : null;
  participant.cell = cell;
  participant.facing = target.facing;
  participant.intent.move = null;
  startDodgeCooldown(state, log, participant);
  emit(log, {
    type: "shadowStep",
    participant: participantRef(participant),
    target: participantRef(target),
    from,
    cell,
    dir: target.facing,
  });
  return true;
}
