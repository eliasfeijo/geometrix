// The triangle's Shadow Step (arcane duelist spec section 5.6, R22; plan
// sections 4, 5 and 9.1): any damage the triangle deals that takes HP off a
// survivor, with the dodge ready, opens it in the slot (stage 6); a dodge
// roughly towards that target then teleports the triangle right behind it,
// or else to one of its sides, facing it (stage 1). It is a contextual
// teleport with no dash: no reach, no path, the dodge's cooldown, no
// invulnerability (R12, R22).

import {
  cellX,
  cellY,
  isRock,
  neighbor,
  opposite,
  type Arena,
  type Dir,
} from "./arena.ts";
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
 * Stage 6: a hit of `participant` on `target` took HP off and left it alive,
 * whatever dealt it: the basic blow, a Riposte, the guard's reflection (B-30,
 * B-31, R22). With the dodge ready now, the Shadow Step opens against it, in
 * place of whatever the slot held (B-32, B-50).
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

/** The sides of a facing, in a fixed order (R22's tie-break). */
const SIDES: Record<Dir, readonly [Dir, Dir]> = {
  up: ["left", "right"],
  down: ["left", "right"],
  left: ["up", "down"],
  right: ["up", "down"],
};

/**
 * Whether a dodge towards `dir` from `from` brings it nearer `to` on that
 * axis: "roughly towards the target" (R22, AD2-D).
 */
export function facesTowards(
  arena: Arena,
  from: number,
  to: number,
  dir: Dir,
): boolean {
  const dx = cellX(arena, to) - cellX(arena, from);
  const dy = cellY(arena, to) - cellY(arena, from);
  switch (dir) {
    case "up":
      return dy < 0;
    case "down":
      return dy > 0;
    case "left":
      return dx < 0;
    case "right":
      return dx > 0;
  }
}

/** Steps between two cells on the grid, ignoring what lies between. */
function gridSteps(arena: Arena, a: number, b: number): number {
  return (
    Math.abs(cellX(arena, a) - cellX(arena, b)) +
    Math.abs(cellY(arena, a) - cellY(arena, b))
  );
}

/** Where a Shadow Step puts the triangle, and the way it then faces. */
export type Landing = { cell: number; facing: Dir };

/**
 * Where `participant` would land behind `target` now (R22, B-34, B-35): the
 * cell right behind it, facing where it faces; if that is taken, the side of
 * the target nearer the triangle (then the fixed order of `SIDES`), facing
 * the target. A cell off the arena, rock or with another creature on it is
 * never one; the triangle's own cell is. Null with none.
 */
export function shadowStepLanding(
  state: BattleState,
  participant: Participant,
  target: Participant,
): Landing | null {
  const { arena } = state;
  const open = (cell: number) =>
    cell >= 0 &&
    !isRock(arena, cell) &&
    freeOfCreatures(state, cell, participant);
  const behind = neighbor(arena, target.cell, opposite(target.facing));
  if (open(behind)) return { cell: behind, facing: target.facing };
  let best: Landing | null = null;
  let bestSteps = 0;
  for (const side of SIDES[target.facing]) {
    const cell = neighbor(arena, target.cell, side);
    if (!open(cell)) continue;
    const steps = gridSteps(arena, participant.cell, cell);
    if (best === null || steps < bestSteps) {
      best = { cell, facing: opposite(side) };
      bestSteps = steps;
    }
  }
  return best;
}

/**
 * Where a dodge of `participant` towards `dir` Shadow Steps to, or null for a
 * normal dodge (R22, B-33, B-36): the slot holds a live Shadow Step whose
 * target is still in the arena, the dodge points roughly towards it, and it
 * has a cell to land on. No reach and no path: it is a teleport.
 */
export function shadowStepCell(
  state: BattleState,
  participant: Participant,
  dir: Dir,
): (Landing & { target: Participant }) | null {
  const { opportunity } = participant.kit;
  if (opportunity?.kind !== "shadowStep") return null;
  if (opportunity.expiresTick <= state.tick) return null;
  const target = findParticipant(state, opportunity.target);
  if (target === undefined) return null;
  if (!facesTowards(state.arena, participant.cell, target.cell, dir))
    return null;
  const landing = shadowStepLanding(state, participant, target);
  return landing === null ? null : { ...landing, target };
}

/**
 * Stage 1, a `dodge` command (B-33..B-38a, R22): a Shadow Step when the slot
 * and the landing allow it, carried out here; else false, and the caller
 * dodges.
 * The step cancels a wind-up as any dodge, consumes the slot, starts the
 * dodge's cooldown, drops the guard and resets the hold, creates no dash, and
 * clears the walking intent, whose held key points through the target. The
 * slot then holds the instant blow for `strikeWindowMs` (owner, AD2), and
 * the target is rooted for `rootMs` (R23).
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
  const { cell, facing, target } = destination;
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
  participant.facing = facing;
  participant.intent.move = null;
  // The target holds its cell a moment, so the blow behind it can land (R23).
  target.kit.rootTicks = msToTicks(
    state.params,
    state.params.kits.shadowStep.rootMs,
  );
  startDodgeCooldown(state, log, participant);
  emit(log, {
    type: "shadowStep",
    participant: participantRef(participant),
    target: participantRef(target),
    from,
    cell,
    dir: facing,
  });
  return true;
}
