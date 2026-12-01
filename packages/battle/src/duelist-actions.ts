// The AI's side of the arcane duelist and of the square's straight charge
// (arcane duelist spec section 5.9, 5.11; plan section 6): the triangle's
// `parry`, `riposte` and `shadowStep` actions, and the square's `charge`
// under the straight rules. Everything is read from the view (B-53): the
// wind-ups' cells, the shots' speed, the attempts, the opportunity, the
// facings. The commands are the human's: `face`, `intent`, `attackOnce`,
// `dodge`.

import {
  alignedDir,
  clearLine,
  DIRS,
  neighbor,
  opposite,
  type Dir,
} from "./arena.ts";
import { blowReach } from "./combat.ts";
import { dodgeIssue, type BattleCommand } from "./commands.ts";
import { straightCharge } from "./kits.ts";
import type { Target } from "./gambits.ts";
import { pickTarget, type Mind } from "./mind.ts";
import { parryOn, seenImpact } from "./parry.ts";
import { msToTicks } from "./params.ts";
import { riposteOn } from "./riposte.ts";
import { nextInt } from "./rng.ts";
import { facesTowards, shadowStepOn } from "./shadow-step.ts";
import type { ViewParticipant } from "./view.ts";

type Commands = BattleCommand[] | null;

const still = (mind: Mind): BattleCommand => ({
  type: "intent",
  id: mind.self.id,
  move: null,
  attack: false,
});

const face = (mind: Mind, dir: Dir): BattleCommand => ({
  type: "face",
  id: mind.self.id,
  dir,
});

/** A press of Space shorter than a tick: the AI's tap (B-11). */
const tap = (mind: Mind): BattleCommand => ({
  type: "attackOnce",
  id: mind.self.id,
});

/** A threat to self as the view shows it: the way it travels, when it lands. */
type Seen = { id: number; impactTick: number; dir: Dir; melee: boolean };

/**
 * The threats self could attempt (B-12), whichever way it faces now: an
 * enemy's wind-up whose line holds its cell, and an enemy's basic shot on
 * its line within the horizon, none attempted before.
 */
function seenThreats(mind: Mind, attempted = false): Seen[] {
  const { state, view, self } = mind;
  const { projectileThreatMs } = state.params.kits.parry;
  const horizon = msToTicks(state.params, projectileThreatMs);
  const threats: Seen[] = [];
  for (const enemy of mind.enemies) {
    const { windup } = enemy.kit;
    if (windup === null || !windup.cells.includes(self.cell)) continue;
    threats.push({
      id: windup.id,
      impactTick: windup.impactTick,
      dir: windup.dir,
      melee: true,
    });
  }
  for (const projectile of view.projectiles) {
    if (projectile.side === self.side) continue;
    if (projectile.fan || projectile.riposted) continue;
    const impact = seenImpact(state, projectile, self.cell);
    if (impact === null || impact - view.tick >= horizon) continue;
    threats.push({
      id: projectile.id,
      impactTick: impact,
      dir: projectile.dir,
      melee: false,
    });
  }
  const tried =
    self.kit.attempts === undefined
      ? []
      : self.kit.attempts.split(",").map(Number);
  return threats.filter((t) => tried.includes(t.id) === attempted);
}

/** The commands that turn self to `dir`, none if it faces it already. */
function turn(mind: Mind, dir: Dir): BattleCommand[] | null {
  if (mind.self.facing === dir) return [];
  // A raised guard or a wind-up refuses to turn (B-8).
  if (mind.self.kit.guard || mind.self.kit.windup !== null) return null;
  return [face(mind, dir)];
}

/**
 * The Parry (B-51, B-52): at a decision, face the threat with the earliest
 * impact (ties by id) and press once its window is open. A press before the
 * window would burn the attempt, so against a wind-up it waits, facing it,
 * with no tap; a shot that is not yet in the window is left to the guard
 * and the other rules. Pressing is all the AI does: whether a decision falls
 * in the window is its reaction's luck, never a perfect timing. With a live
 * attempt on a threat still to land it holds its cell, facing it, and does
 * nothing else: a step or a dodge before the impact would waste the Parry
 * (the measured fault of the first version: a hard AI pressed in the window
 * and then stepped out of the line).
 */
export function parry(mind: Mind): Commands {
  if (!parryOn(mind.state, mind.participant)) return null;
  const threats = seenThreats(mind);
  if (threats.length === 0) {
    const pending = seenThreats(mind, true).filter(
      (t) => t.impactTick >= mind.view.tick,
    );
    return pending.length === 0 ? null : [still(mind)];
  }
  const first = threats.reduce((a, b) =>
    b.impactTick < a.impactTick ||
    (b.impactTick === a.impactTick && b.id < a.id)
      ? b
      : a,
  );
  const turned = turn(mind, opposite(first.dir));
  if (turned === null) return null;
  const { windowMs } = mind.state.params.kits.parry;
  const ahead = first.impactTick - mind.view.tick;
  if (ahead < msToTicks(mind.state.params, windowMs)) {
    return [...turned, still(mind), tap(mind)];
  }
  return first.melee ? [...turned, still(mind)] : null;
}

/**
 * The Riposte (B-45, B-51), or the instant blow after a Shadow Step (R17):
 * with one in the slot and a target in front within the basic's reach, press.
 * A melee target not in front but in reach is faced first; a captured shot
 * goes back the way it came whatever self faces.
 */
export function riposte(mind: Mind): Commands {
  const { state, self, participant } = mind;
  const opportunity = self.kit.opportunity;
  if (opportunity === null || opportunity.expiresTick <= mind.view.tick) {
    return null;
  }
  if (opportunity.kind === "shadowStep") return null;
  if (opportunity.kind === "projectile") {
    return riposteOn(state, participant) ? [still(mind), tap(mind)] : null;
  }
  if (opportunity.kind === "melee" && !riposteOn(state, participant)) {
    return null;
  }
  const reach = blowReach(state.params, participant);
  if (reach === null) return null;
  const wanted =
    opportunity.kind === "melee"
      ? mind.enemies.filter((e) => e.id === opportunity.target)
      : mind.enemies;
  for (const dir of DIRS) {
    const line = clearLine(state.arena, self.cell, dir, reach);
    if (!wanted.some((e) => line.includes(e.cell))) continue;
    const turned = turn(mind, dir);
    if (turned === null) return null;
    return [...turned, still(mind), tap(mind)];
  }
  return null;
}

/**
 * The Shadow Step (B-47, R22): with one open, its landing valid and the dodge
 * ready, the double tap towards the target, along the axis that is farther
 * (an even split is drawn). It sits after the dodge in the presets, so a
 * dodge the AI needs is not spent here: that is the weighing against
 * keeping it.
 */
export function shadowStep(mind: Mind): Commands {
  const { state, self } = mind;
  const opportunity = self.kit.opportunity;
  if (opportunity?.kind !== "shadowStep") return null;
  if (opportunity.expiresTick <= mind.view.tick) return null;
  if (opportunity.landing === null) return null;
  if (!shadowStepOn(state, mind.participant)) return null;
  if (dodgeIssue(state, mind.participant) !== null) return null;
  const target = mind.enemies.find((e) => e.id === opportunity.target);
  if (target === undefined) return null;
  const { arena } = state;
  const axis = (dir: Dir) =>
    dir === "up" || dir === "down"
      ? Math.abs(
          Math.floor(target.cell / arena.width) -
            Math.floor(self.cell / arena.width),
        )
      : Math.abs((target.cell % arena.width) - (self.cell % arena.width));
  const ways = DIRS.filter((d) =>
    facesTowards(arena, self.cell, target.cell, d),
  );
  if (ways.length === 0) return null;
  const far = Math.max(...ways.map(axis));
  const best = ways.filter((d) => axis(d) === far);
  const dir =
    best.length === 1 ? best[0]! : best[nextInt(state.rng, best.length)]!;
  return [{ type: "dodge", id: self.id, dir }, still(mind)];
}

// The straight charge (B-58, B-59, B-60). ---------------------------------

/** Whether nobody and nothing stands on `cell`: it is open floor. */
function open(mind: Mind, cell: number): boolean {
  return (
    cell >= 0 && mind.state.arena.rock[cell] === 0 && !mind.occupied.has(cell)
  );
}

/**
 * Whether `target` has trouble getting out of a charge coming along `dir`
 * (R26): it is winding up a blow, it holds a raised guard (which keeps it
 * from walking; owner, AD3), it is stunned or rooted, it faces away along
 * the line (it is moving away), or neither cell beside it is free.
 */
function hardToEscape(mind: Mind, target: ViewParticipant, dir: Dir): boolean {
  const { kit } = target;
  if (kit.windup !== null || kit.guard) return true;
  if (kit.stunTicks > 0 || kit.rootTicks > 0) return true;
  if (target.facing === dir) return true;
  const sides: readonly Dir[] =
    dir === "up" || dir === "down" ? ["left", "right"] : ["up", "down"];
  const { arena } = mind.state;
  return sides.every((side) => !open(mind, neighbor(arena, target.cell, side)));
}

/**
 * The first cell of the free line ahead that is taken, and by whom: an enemy,
 * or something else that would end the run (B-58d), or null with the line
 * open to rock or the edge.
 */
function firstOnLine(
  mind: Mind,
  dir: Dir,
): { enemy: ViewParticipant | null; line: number[] } {
  const { arena } = mind.state;
  const line = clearLine(
    arena,
    mind.self.cell,
    dir,
    arena.width + arena.height,
  );
  const free: number[] = [];
  for (const cell of line) {
    const there = mind.view.participants.find((p) => p.cell === cell);
    if (there !== undefined) {
      const enemy = there.side === mind.self.side ? null : there;
      return { enemy, line: free };
    }
    free.push(cell);
  }
  return { enemy: null, line: free };
}

/**
 * Whether the AI keeps running at nobody on the line (B-60): easy always
 * does, normal never, hard while an enemy not facing the square, or winding
 * up, stands beside a cell of the line.
 */
function keepsRunning(mind: Mind, dir: Dir, line: number[]): boolean {
  if (mind.self.reaction === "easy") return true;
  if (mind.self.reaction === "normal") return false;
  const { arena } = mind.state;
  const beside = new Set<number>();
  for (const cell of line) {
    for (const d of DIRS) beside.add(neighbor(arena, cell, d));
  }
  return mind.enemies.some(
    (e) =>
      beside.has(e.cell) &&
      (e.kit.windup !== null || e.facing !== opposite(dir)),
  );
}

/**
 * The square's straight charge: start only at a target hard to escape on a
 * clear line of at least `gambits.chargeMinCells`; once running, hold while
 * an enemy is on the line ahead, and cancel (Space up) by the difficulty
 * when none is.
 */
export function runStraightCharge(mind: Mind, by: Target): Commands {
  const { state, self, participant } = mind;
  const { kit } = participant;
  const { params, arena } = state;
  const running = self.kit.chargeDir ?? null;
  if (running !== null) {
    const ahead = firstOnLine(mind, running);
    if (ahead.enemy !== null || keepsRunning(mind, running, ahead.line)) {
      return [{ type: "intent", id: self.id, move: running, attack: true }];
    }
    return [still(mind)];
  }
  const holding = kit.pressed > 0 && !kit.spent;
  if (!holding && self.cooldownTicks > 1) return null;
  const target = pickTarget(mind, by);
  if (target === null) return holding ? [still(mind)] : null;
  const dir = alignedDir(
    arena,
    self.cell,
    target.cell,
    arena.width + arena.height,
  );
  const distance =
    Math.abs((target.cell % arena.width) - (self.cell % arena.width)) +
    Math.abs(
      Math.floor(target.cell / arena.width) -
        Math.floor(self.cell / arena.width),
    );
  const ready =
    dir !== null &&
    distance >= params.gambits.chargeMinCells &&
    firstOnLine(mind, dir).enemy?.id === target.id &&
    hardToEscape(mind, target, dir);
  if (!ready) return holding ? [still(mind)] : null;
  return [
    face(mind, dir),
    { type: "intent", id: self.id, move: dir, attack: true },
  ];
}

/** Whether the square's charge is the straight one in these params. */
export const isStraight = (mind: Mind): boolean =>
  straightCharge(mind.state.params);
