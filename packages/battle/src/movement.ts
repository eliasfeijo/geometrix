// Movement on the grid (spec M-1..M-3, D5, D8; plan sections 3, 7): one cell,
// one creep, four directions, at the DNA's battle speed slowed by the carry.

import { isRock, neighbor } from "./arena.ts";
import { emit, participantRef, type BattleEventLog } from "./events.ts";
import { chargeStrike, participantAt, type Hit } from "./combat.ts";
import { canCharge, chargePermille, skillEnabled } from "./kits.ts";
import { CELL_COST, pointsPerTick } from "./params.ts";
import { nextInt } from "./rng.ts";
import { carryTotal, type BattleState, type Participant } from "./state.ts";

/**
 * The carry brake (spec D8), in per mille of the speed: linear in the load,
 * down to 1000 − fullBrakePermille with a full bag.
 */
export function brakePermille(
  state: BattleState,
  participant: Participant,
): number {
  const brake = state.params.carry.fullBrakePermille;
  return (
    1000 -
    Math.floor((brake * carryTotal(participant.carry)) / participant.capacity)
  );
}

/** Movement points a participant gains per tick, carry brake included. */
export function moveGain(state: BattleState, participant: Participant): number {
  const full = pointsPerTick(
    state.params,
    state.params.dna[participant.dna].cellsPerSecond,
  );
  return Math.floor((full * brakePermille(state, participant)) / 1000);
}

/**
 * Stage 3, the turn (plan P3): whoever means to walk faces that way, even if
 * the way is blocked (spec M-2: against rock or a body, it only turns). A
 * dash, a guard and a wind-up (arcane duelist spec B-8) keep the facing.
 */
export function turnToIntent(state: BattleState): void {
  for (const participant of state.participants) {
    const { dash, guard, windup } = participant.kit;
    if (
      participant.intent.move !== null &&
      dash === null &&
      !guard &&
      windup === null
    ) {
      participant.facing = participant.intent.move;
    }
  }
}

/** A square holding Space, its attack ready (kits spec SQ-1, SQ-4). */
function strikesOnCollision(
  state: BattleState,
  participant: Participant,
): boolean {
  const { skill, held } = participant.kit;
  return (
    skill === "strike" &&
    skillEnabled(state.params, skill) &&
    held > 0 &&
    participant.cooldownTicks === 0
  );
}

/**
 * The dashes (kits spec DG-1, plan P5), before the walkers, in id order and
 * with no rng: one cell per tick, stopping for good before rock, a creep, a
 * cell another dash took, or the grid's end. They add their cells to `taken`.
 */
function moveDashes(state: BattleState, taken: Set<number>): void {
  for (const participant of state.participants) {
    const { dash } = participant.kit;
    if (dash === null) continue;
    const target = neighbor(state.arena, participant.cell, dash.dir);
    if (target < 0 || isRock(state.arena, target) || taken.has(target)) {
      dash.cellsLeft = 0;
      continue;
    }
    participant.cell = target;
    taken.add(target);
    dash.cellsLeft -= 1;
  }
}

/**
 * Stage 4, movement (spec M-1..M-3, D22). Points accumulate every tick at the
 * DNA's speed, slowed by the carry: while the intent is to walk, and also
 * while standing, but then only up to CELL_COST. So a creep that stood for
 * the time of a cell has its step ready and leaves on the tick after the
 * order to walk; tapping the key never walks faster than holding it, since
 * standing only caps what holding would have kept. With a full cell's worth,
 * the creep steps into the next cell unless it is off the grid, rock, or
 * taken at the start of the stage (someone leaving a cell frees it only for
 * the next tick). Points past CELL_COST carry over a step, so the pace
 * matches the speed; a blocked creep, or one that loses a dispute, holds
 * CELL_COST and steps as soon as the cell is free. Two creeps stepping into
 * the same cell: the rng picks one, among the candidates in id order, with
 * one call per dispute, disputes in the order of their first candidate's id.
 */
export function moveParticipants(
  state: BattleState,
  log: BattleEventLog,
  hits: Hit[],
): void {
  const taken = new Set(state.participants.map((p) => p.cell));
  const contenders = new Map<number, Participant[]>();
  moveDashes(state, taken);
  for (const participant of state.participants) {
    // A Shadow Step's root runs out whatever else holds the creep (R23).
    const rooted = participant.kit.rootTicks > 0;
    if (rooted) participant.kit.rootTicks -= 1;
    // The dash is this tick's whole movement.
    if (participant.kit.dash !== null) continue;
    const dir = participant.intent.move;
    // A stun stops the walk, and no points pile up under it (spec B-4).
    if (participant.kit.stunTicks > 0) {
      participant.kit.stunTicks -= 1;
      continue;
    }
    // Nor does a guarding creep walk or save up points (TR-1).
    if (participant.kit.guard) continue;
    let gain = moveGain(state, participant);
    // A wind-up roots it (arcane duelist spec B-8), and so does a Shadow
    // Step on its target (R23): its points fill as when standing, and the
    // intent walks again once it is over. It turned in stage 3 all the same.
    if (participant.kit.windup !== null || rooted) {
      participant.movePoints = Math.min(
        participant.movePoints + gain,
        CELL_COST,
      );
      continue;
    }
    // Walking with the bar held is the charge (SQ-3), on top of the load's
    // brake; its ticks run out, the bar stays (D5).
    if (dir !== null && canCharge(state.params, participant)) {
      const { kit } = participant;
      gain = Math.floor((gain * chargePermille(state.params, kit.held)) / 1000);
      if (kit.charged === 0) {
        emit(log, {
          type: "charge",
          participant: participantRef(participant),
          dir,
        });
      }
      kit.charged += 1;
    }
    participant.movePoints += gain;
    if (dir === null) {
      participant.movePoints = Math.min(participant.movePoints, CELL_COST);
      continue;
    }
    if (participant.movePoints < CELL_COST) continue;
    const target = neighbor(state.arena, participant.cell, dir);
    if (target < 0 || isRock(state.arena, target) || taken.has(target)) {
      participant.movePoints = CELL_COST;
      if (strikesOnCollision(state, participant)) {
        const there = participantAt(state, target);
        if (there !== undefined && there.side !== participant.side) {
          chargeStrike(state, log, hits, participant, there, dir);
        }
      }
      continue;
    }
    const list = contenders.get(target);
    if (list === undefined) contenders.set(target, [participant]);
    else list.push(participant);
  }
  for (const [target, list] of contenders) {
    const winner =
      list.length === 1 ? list[0]! : list[nextInt(state.rng, list.length)]!;
    for (const participant of list) {
      if (participant === winner) {
        participant.cell = target;
        participant.movePoints -= CELL_COST;
      } else {
        participant.movePoints = CELL_COST;
      }
    }
  }
}
