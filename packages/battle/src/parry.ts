// The triangle's Parry (arcane duelist spec section 5.3, R6–R9; plan sections
// 4 and 5). A press of Space (B-11) registers one attempt against one threat
// in front of the guard skill's owner: the eligible one with the earliest
// predicted impact, then the lowest id (B-12, B-13). Pressed within the
// window, which ends on the impact tick, the attempt is live, and the threat
// is parried when it reaches the triangle frontally (B-15); pressed earlier,
// it is burned. Either way that threat is never selected again by this
// triangle, so one press never parries two attacks and a held Space never
// makes a new attempt.

import { clearLine, isRock, neighbor, opposite, type Dir } from "./arena.ts";
import { blowReach } from "./combat.ts";
import {
  emit,
  participantRef,
  refById,
  type BattleEventLog,
} from "./events.ts";
import { cancelPendingWindup, skillEnabled } from "./kits.ts";
import { CELL_COST, msToTicks, pointsPerTick } from "./params.ts";
import type { BattleState, Participant, Projectile } from "./state.ts";

/** Whether `participant`'s presses parry: the guard skill, both switches on. */
export function parryOn(state: BattleState, participant: Participant): boolean {
  const { params } = state;
  return (
    params.kits.parry.enabled === 1 &&
    participant.kit.skill === "guard" &&
    skillEnabled(params, "guard")
  );
}

/** A threat at a press: its id and the tick it is predicted to land on. */
export type Threat = { id: number; impactTick: number };

/**
 * The tick `projectile` would enter `cell` if nothing on it moved (B-12,
 * R8): along its line, with no rock between and within its remaining range;
 * null when it never would. Stage 5 adds the shot's points before it moves,
 * so this tick's move is the first.
 */
export function projectileImpact(
  state: BattleState,
  projectile: Pick<
    Projectile,
    "cell" | "dir" | "cellsLeft" | "points" | "cellsPerSecond"
  >,
  cell: number,
): number | null {
  const { arena } = state;
  let at = projectile.cell;
  let cells = 0;
  while (at !== cell) {
    if (cells === projectile.cellsLeft) return null;
    const next = neighbor(arena, at, projectile.dir);
    if (next < 0 || isRock(arena, next)) return null;
    at = next;
    cells += 1;
  }
  if (cells === 0) return null;
  const gain = pointsPerTick(state.params, projectile.cellsPerSecond);
  const need = cells * CELL_COST - projectile.points;
  const moves = Math.floor((need + gain - 1) / gain);
  return state.tick + moves - 1;
}

/**
 * When `projectile` enters its next cell if nothing moves, and the movement
 * points it keeps after that (the view's: they change only on an entry).
 * Stage 5 adds the shot's points before it moves, so this tick's move is the
 * first.
 */
export function projectileEntry(
  state: BattleState,
  projectile: Pick<Projectile, "points" | "cellsPerSecond">,
): { entryTick: number; entryPoints: number } {
  const gain = pointsPerTick(state.params, projectile.cellsPerSecond);
  const moves = Math.max(
    1,
    Math.floor((CELL_COST - projectile.points + gain - 1) / gain),
  );
  return {
    entryTick: state.tick + moves - 1,
    entryPoints: projectile.points + moves * gain - CELL_COST,
  };
}

/**
 * The tick a shot, as the view shows it, would enter `cell` (the same as
 * `projectileImpact` on the state): null when it never would. Read by the
 * AI, which sees no movement points (arcane duelist B-53).
 */
export function seenImpact(
  state: BattleState,
  projectile: {
    cell: number;
    dir: Dir;
    cellsLeft: number;
    cellsPerSecond: number;
    entryTick: number;
    entryPoints: number;
  },
  cell: number,
): number | null {
  const { arena } = state;
  let at = projectile.cell;
  let cells = 0;
  while (at !== cell) {
    if (cells === projectile.cellsLeft) return null;
    const next = neighbor(arena, at, projectile.dir);
    if (next < 0 || isRock(arena, next)) return null;
    at = next;
    cells += 1;
  }
  if (cells === 0) return null;
  const gain = pointsPerTick(state.params, projectile.cellsPerSecond);
  let tick = projectile.entryTick;
  let points = projectile.entryPoints;
  for (let i = 1; i < cells; i++) {
    const moves = Math.floor((CELL_COST - points + gain - 1) / gain);
    tick += moves;
    points += moves * gain - CELL_COST;
  }
  return tick;
}

/**
 * The threats `participant` may attempt now (B-12): an enemy's melee wind-up
 * whose line reaches its cell, and an enemy's basic shot coming at it whose
 * predicted impact is within `kits.parry.projectileThreatMs`; both frontal by
 * its facing now, and neither attempted before.
 */
export function parryThreats(
  state: BattleState,
  participant: Participant,
): Threat[] {
  const { params, arena } = state;
  const threats: Threat[] = [];
  const facing = participant.facing;
  for (const attacker of state.participants) {
    const { windup } = attacker.kit;
    if (windup === null || attacker.side === participant.side) continue;
    if (windup.dir !== opposite(facing)) continue;
    const reach = blowReach(params, attacker);
    if (reach === null) continue;
    const line = clearLine(arena, attacker.cell, windup.dir, reach);
    if (!line.includes(participant.cell)) continue;
    threats.push({ id: windup.id, impactTick: windup.impactTick });
  }
  const horizon = msToTicks(params, params.kits.parry.projectileThreatMs);
  for (const projectile of state.projectiles) {
    if (projectile.side === participant.side || projectile.fan) continue;
    // A returned shot is not captured again (B-29a).
    if (projectile.riposted) continue;
    if (projectile.dir !== opposite(facing)) continue;
    const impact = projectileImpact(state, projectile, participant.cell);
    if (impact === null || impact - state.tick >= horizon) continue;
    threats.push({ id: projectile.id, impactTick: impact });
  }
  const attempted = new Set(participant.kit.attempts.map((a) => a.threat));
  return threats.filter((t) => !attempted.has(t.id));
}

/**
 * A press of `participant` (B-13): the attempt against the earliest threat
 * (ties by the lowest id), live in the ordinary window, Perfect in its own,
 * burned before, which says so (`parryBurned`). Returns whether it is live;
 * nothing is registered with no threat.
 */
export function pressParry(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
): boolean {
  const threats = parryThreats(state, participant);
  if (threats.length === 0) return false;
  const first = threats.reduce((a, b) =>
    b.impactTick < a.impactTick ||
    (b.impactTick === a.impactTick && b.id < a.id)
      ? b
      : a,
  );
  const { windowMs, perfectWindowMs } = state.params.kits.parry;
  const ahead = first.impactTick - state.tick;
  const live = ahead < msToTicks(state.params, windowMs);
  const perfect = ahead < msToTicks(state.params, perfectWindowMs);
  const { attempts } = participant.kit;
  attempts.push({ threat: first.id, live, perfect: live && perfect });
  attempts.sort((a, b) => a.threat - b.threat);
  if (!live) {
    emit(log, {
      type: "parryBurned",
      participant: participantRef(participant),
      threat: first.id,
      cell: participant.cell,
    });
  }
  return live;
}

/**
 * The attempts whose threats are gone (landed, cancelled, out of the arena)
 * leave with them (B-14, plan section 4).
 */
export function pruneAttempts(state: BattleState): void {
  let live: Set<number> | null = null;
  for (const { kit } of state.participants) {
    if (kit.attempts.length === 0) continue;
    live ??= new Set([
      ...state.participants.flatMap((p) =>
        p.kit.windup === null ? [] : [p.kit.windup.id],
      ),
      ...state.projectiles.map((p) => p.id),
    ]);
    const alive = live;
    kit.attempts = kit.attempts.filter((a) => alive.has(a.threat));
  }
}

/**
 * Whether `target` parries `threat`, a blow or shot of `by` travelling `dir`
 * that reaches it now (B-15, B-17): a live attempt and the threat frontal at
 * this moment. A Parry cancels the target's own pending wind-up and says so,
 * unless that blow lands this tick too (R24).
 */
export function parries(
  state: BattleState,
  log: BattleEventLog,
  by: number,
  target: Participant,
  threat: number,
  dir: Dir,
  kind: "melee" | "projectile",
): boolean {
  const { attempts } = target.kit;
  const index = attempts.findIndex((a) => a.threat === threat);
  if (index < 0) return false;
  const attempt = attempts[index]!;
  if (!attempt.live || target.facing !== opposite(dir)) return false;
  if (!parryOn(state, target)) return false;
  attempts.splice(index, 1);
  cancelPendingWindup(state, log, target, "parry");
  emit(log, {
    type: attempt.perfect ? "perfectParry" : "parried",
    participant: participantRef(target),
    from: refById(state, by),
    threat,
    kind,
    cell: target.cell,
  });
  return true;
}
