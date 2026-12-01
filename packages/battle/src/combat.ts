// The attack (spec A-1..A-5, D4; plan sections 3, 7, P3): stages 3, 5 and 6
// of the tick. Every DNA's kit is in the params: a projectile speed of 0 is a
// melee attack that lands at once, anything else fires a projectile that
// walks cell by cell.
//
// Hits are simultaneous within a tick: stages 3 and 5 only record them, and
// stage 6 applies them all, so two creeps that strike each other in the same
// tick both land their blow, whatever their ids. Whoever is struck down still
// moves in stage 4 and dies in stage 6, where it stands.

import { clearLine, isRock, neighbor, opposite, type Dir } from "./arena.ts";
import {
  emit,
  participantRef,
  refById,
  type BattleEventLog,
} from "./events.ts";
import { addToPile } from "./carry.ts";
import {
  barTicks,
  blow,
  byBar,
  cancelPendingWindup,
  cancelWindup,
  dropGuard,
  skillEnabled,
} from "./kits.ts";
import { parries } from "./parry.ts";
import { captureShot, openMeleeRiposte, riposteTarget } from "./riposte.ts";
import { openShadowStep } from "./shadow-step.ts";
import {
  CELL_COST,
  msToTicks,
  pointsPerTick,
  type BattleParams,
} from "./params.ts";
import {
  carryTotal,
  depart,
  findParticipant,
  type BattleState,
  type Participant,
  type Projectile,
} from "./state.ts";

/**
 * A blow that landed this tick, applied in stage 6; `stunTicks` stops the
 * target's walking (the strike).
 */
export type Hit = {
  by: number;
  target: number;
  damage: number;
  /**
   * The way the blow or the shot travels (arcane duelist spec section 5.0):
   * the same as the target's facing in stage 6 is a backstab (B-39).
   */
  dir: Dir;
  /**
   * A basic melee blow (instant or wound up, the lance's too) or a Riposte:
   * the hits that may open a triangle's Shadow Step (B-30, B-31).
   */
  kind?: "melee" | "riposte";
  stunTicks?: number;
  /** A charged enough strike: a raised guard comes down (SQ-6). */
  breakGuard?: boolean;
};

/** The participant on `cell`, if any (one cell, one creep: spec D5). */
export function participantAt(
  state: BattleState,
  cell: number,
): Participant | undefined {
  return state.participants.find((p) => p.cell === cell);
}

/**
 * An enemy of `side` on `cell` that can be hit: allies neither block nor take
 * the shot (D4), and a dashing creep lets shots and blows pass (kits spec
 * DG-2).
 */
function enemyAt(
  state: BattleState,
  cell: number,
  side: number,
): Participant | undefined {
  const there = participantAt(state, cell);
  if (there === undefined || there.side === side) return undefined;
  return there.kit.dash === null ? there : undefined;
}

/** The charged strike's event, when the bar released goes out with it. */
function announceStrike(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
): void {
  const { skill, released } = participant.kit;
  if (released === null || skill !== "strike") return;
  const bar = barTicks(state.params, skill);
  emit(log, {
    type: "strike",
    participant: participantRef(participant),
    dir: participant.facing,
    chargePermille: Math.floor((released * 1000) / bar),
  });
}

/** The events of an attack going out, charged strike included. */
function announceAttack(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
): void {
  emit(log, {
    type: "attacked",
    participant: participantRef(participant),
    dir: participant.facing,
  });
  announceStrike(state, log, participant);
}

/**
 * The reach of a participant's melee blow, or null when its basic attack is
 * a shot: the DNA's range with a projectile speed of 0 (the triangle's melee
 * basic, arcane duelist spec B-1), the lance's with the lance on (B-5a).
 */
export function blowReach(
  params: BattleParams,
  participant: Participant,
): number | null {
  const { lance } = params.kits;
  if (participant.kit.skill === "guard" && lance.enabled === 1) {
    return lance.range;
  }
  const kit = params.dna[participant.dna];
  return kit.projectileCellsPerSecond === 0 ? kit.range : null;
}

/** A melee blow's ticks of wind-up (arcane duelist spec B-6); 0 is instant. */
export function windupTicks(
  params: BattleParams,
  participant: Participant,
): number {
  return msToTicks(params, params.dna[participant.dna].windupMs);
}

/**
 * Whether `target`'s raised guard stops a melee blow travelling `dir` (arcane
 * duelist spec B-17d, B-17e): it faces the blow, and the blow does not break
 * it. A blow that breaks it lands whole, and stage 6 drops the guard.
 */
function guardBlocks(
  params: BattleParams,
  target: Participant,
  dir: Dir,
  struck: { breakGuard?: boolean },
): boolean {
  return (
    params.kits.guard.blocksMelee === 1 &&
    target.kit.guard &&
    target.facing === opposite(dir) &&
    struck.breakGuard !== true
  );
}

/** A melee blow stopped on a guard: no hit, so no damage, no stun, no clock. */
function blockMelee(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
  target: Participant,
): void {
  emit(log, {
    type: "blocked",
    participant: participantRef(target),
    from: participantRef(participant),
    cell: target.cell,
  });
}

/**
 * A melee blow from `participant`'s cell towards `dir`: it hits the first
 * enemy on the clear line within `reach`, or misses (spec A-2; arcane
 * duelist B-9). A dashing creep lets it pass (DG-2). On the target, in order
 * (B-17f): a wind-up's blow (`threat`, its id) may be parried, then a guard
 * facing it blocks it unless the blow breaks it (B-17d, B-17e), else it hits.
 */
function strikeLine(
  state: BattleState,
  log: BattleEventLog,
  hits: Hit[],
  participant: Participant,
  dir: Dir,
  reach: number,
  struck: { damage: number; stunTicks: number; breakGuard?: boolean },
  threat?: number,
): void {
  const line = clearLine(state.arena, participant.cell, dir, reach);
  for (const cell of line) {
    const target = enemyAt(state, cell, participant.side);
    if (target === undefined) continue;
    if (
      threat !== undefined &&
      parries(state, log, participant.id, target, threat, dir, "melee")
    ) {
      openMeleeRiposte(state, target, participant.id);
      return;
    }
    if (guardBlocks(state.params, target, dir, struck)) {
      blockMelee(state, log, participant, target);
      return;
    }
    hits.push({
      by: participant.id,
      target: target.id,
      damage: struck.damage,
      dir,
      kind: "melee",
      ...(struck.stunTicks > 0 && { stunTicks: struck.stunTicks }),
      ...(struck.breakGuard === true && { breakGuard: true }),
    });
    return;
  }
}

/**
 * Stage 3b, a wind-up's impact (arcane duelist spec B-9): the blow lands as
 * it was fixed at the start, from the attacker's cell in the locked
 * direction, at the reach it has now.
 */
function landWindup(
  state: BattleState,
  log: BattleEventLog,
  hits: Hit[],
  participant: Participant,
): void {
  const windup = participant.kit.windup!;
  participant.kit.windup = null;
  emit(log, {
    type: "attacked",
    participant: participantRef(participant),
    dir: windup.dir,
    windup: windup.id,
  });
  const reach = blowReach(state.params, participant);
  if (reach === null) return;
  strikeLine(
    state,
    log,
    hits,
    participant,
    windup.dir,
    reach,
    windup,
    windup.id,
  );
}

/**
 * Stage 3b, a Riposte taken this tick (arcane duelist spec B-19, B-29, R10).
 * The melee one is a blow on its target at once, whatever the attack's
 * cooldown, which it restarts; a guard facing it blocks it, and a dashing
 * creep lets it pass. The captured shot leaves the triangle's cell back the
 * way it came, as the triangle's own, and the triangle turns that way. It
 * comes before the triangle's own pending wind-up, which it cancels, unless
 * that blow lands this tick too (R21, R24).
 */
function riposte(
  state: BattleState,
  log: BattleEventLog,
  hits: Hit[],
  participant: Participant,
): void {
  const { kit } = participant;
  const taken = kit.riposting!;
  kit.riposting = null;
  cancelPendingWindup(state, log, participant, "riposte");
  if (taken.kind === "shadowStrike") {
    shadowStrike(state, log, hits, participant);
    return;
  }
  const { riposte: params } = state.params.kits;
  const scaled = (value: number, permille: number) =>
    Math.floor((value * permille) / 1000);
  const dir =
    taken.kind === "melee" ? participant.facing : opposite(taken.shot.dir);
  emit(log, {
    type: "riposte",
    participant: participantRef(participant),
    kind: taken.kind,
    dir,
  });
  if (taken.kind === "projectile") {
    const { shot } = taken;
    const range = scaled(shot.range, params.projectileRangePermille);
    participant.facing = dir;
    state.projectiles.push({
      id: state.nextId++,
      owner: participant.id,
      side: participant.side,
      cell: participant.cell,
      dir,
      points: 0,
      cellsLeft: range,
      damage: scaled(shot.damage, params.projectileDamagePermille),
      cellsPerSecond: scaled(
        shot.cellsPerSecond,
        params.projectileSpeedPermille,
      ),
      range,
      fan: false,
      riposted: true,
    });
    return;
  }
  const { cooldownMs, damage } = state.params.dna[participant.dna];
  participant.cooldownTicks = msToTicks(state.params, cooldownMs);
  const target = riposteTarget(state, participant, taken.target);
  if (target === null || target.kit.dash !== null) return;
  if (guardBlocks(state.params, target, dir, {})) {
    blockMelee(state, log, participant, target);
    return;
  }
  hits.push({
    by: participant.id,
    target: target.id,
    damage: scaled(participant.damage ?? damage, params.meleeDamagePermille),
    dir,
    kind: "riposte",
  });
}

/**
 * Stage 3b, the blow a press makes right after a Shadow Step (owner, AD2): the
 * basic melee blow, at once, with no wind-up, whatever the attack's cooldown,
 * which it restarts, as a melee Riposte does (B-19). It strikes in front, on
 * the clear line within the basic reach, with the guard's rules (B-17d), and
 * with the target's back to it, the backstab doubles it in stage 6.
 */
function shadowStrike(
  state: BattleState,
  log: BattleEventLog,
  hits: Hit[],
  participant: Participant,
): void {
  const { cooldownMs, damage } = state.params.dna[participant.dna];
  participant.cooldownTicks = msToTicks(state.params, cooldownMs);
  announceAttack(state, log, participant);
  const reach = blowReach(state.params, participant);
  if (reach === null) return;
  const struck = { damage: participant.damage ?? damage, stunTicks: 0 };
  strikeLine(state, log, hits, participant, participant.facing, reach, struck);
}

/**
 * The charge's collision (kits spec SQ-4, plan P8), from stage 4: the strike
 * goes out by itself on the enemy the square steps into, stepping `dir`, with
 * the bar as its charge, and lands with this tick's hits. The hold is spent:
 * the bar and the charge come back with the attack's cooldown (SQ-5). A guard
 * facing the step blocks it unless the strike breaks it (arcane duelist spec
 * B-17d, B-17e); it is spent all the same.
 */
export function chargeStrike(
  state: BattleState,
  log: BattleEventLog,
  hits: Hit[],
  participant: Participant,
  target: Participant,
  dir: Dir,
): void {
  const { kit } = participant;
  const { cooldownMs, damage } = state.params.dna[participant.dna];
  kit.released = kit.held;
  participant.cooldownTicks = msToTicks(state.params, cooldownMs);
  emit(log, {
    type: "collision",
    participant: participantRef(participant),
    target: participantRef(target),
  });
  announceAttack(state, log, participant);
  // The blow on a dashing creep is lost (DG-2); the strike is spent anyway.
  if (target.kit.dash === null) {
    const struck = blow(
      state.params,
      participant,
      participant.damage ?? damage,
    );
    if (guardBlocks(state.params, target, dir, struck)) {
      blockMelee(state, log, participant, target);
    } else {
      hits.push({ by: participant.id, target: target.id, dir, ...struck });
    }
  }
  kit.held = 0;
  kit.charged = 0;
  kit.spent = true;
}

/** The lanes beside the facing one. */
export const BESIDE: Record<Dir, readonly [Dir, Dir]> = {
  up: ["left", "right"],
  down: ["left", "right"],
  left: ["up", "down"],
  right: ["up", "down"],
};

/**
 * The fan (kits spec CI-1..CI-3): three shots at once, on the cell in front
 * and the two front diagonals, each straight along its lane, with the range
 * of the bar released. A start cell that is rock or off the grid has none.
 * It starts its own cooldown.
 */
function fireFan(
  state: BattleState,
  log: BattleEventLog,
  participant: Participant,
  released: number,
  damage: number,
): void {
  const { fan } = state.params.kits;
  const { projectileCellsPerSecond } = state.params.dna[participant.dna];
  const { facing: dir } = participant;
  const range = byBar(
    fan.minRange,
    fan.maxRange,
    released,
    barTicks(state.params, "fan"),
  );
  participant.kit.skillCooldownTicks = msToTicks(state.params, fan.cooldownMs);
  emit(log, {
    type: "fan",
    participant: participantRef(participant),
    dir,
    range,
  });
  const front = neighbor(state.arena, participant.cell, dir);
  if (front < 0) return;
  const sides = BESIDE[dir].map((d) => neighbor(state.arena, front, d));
  for (const cell of [front, ...sides]) {
    if (cell < 0 || isRock(state.arena, cell)) continue;
    state.projectiles.push({
      id: state.nextId++,
      owner: participant.id,
      side: participant.side,
      cell,
      dir,
      points: 0,
      cellsLeft: range - 1,
      damage,
      cellsPerSecond: projectileCellsPerSecond,
      range,
      fan: true,
      riposted: false,
    });
  }
}

/**
 * Stage 3, the attack (spec A-1..A-3), after the turn: everyone whose
 * cooldown is over and who means to attack (or armed the latch) strikes
 * towards where it faces, and restarts the cooldown. The cooldown counts down
 * first, so a cooldown of n ticks lets one attack out every n ticks. A melee
 * attack hits the first enemy on the clear line within range (the cell in
 * front, with range 1), or misses; the guard skill's, with the lance on, is
 * one of those, up to the lance's reach (kits spec TR-6, plan P13);
 * a released fan goes out whatever the attack's cooldown, and restarts it; a ranged one spawns a projectile on the
 * cell in front, unless that is rock or off the grid.
 */
export function attack(
  state: BattleState,
  log: BattleEventLog,
  hits: Hit[],
): void {
  for (const participant of state.participants) {
    if (participant.cooldownTicks > 0) participant.cooldownTicks -= 1;
    if (participant.kit.riposting !== null) {
      riposte(state, log, hits, participant);
    }
    // A wind-up lands at its tick; until then no other attack goes out.
    const pending = participant.kit.windup;
    const { intent } = participant;
    if (pending !== null) {
      if (pending.impactTick > state.tick) continue;
      landWindup(state, log, hits, participant);
      // Free again, it faces where it means to walk, as stage 3 would have
      // turned it (arcane duelist spec B-8).
      const { dash, guard } = participant.kit;
      if (intent.move !== null && dash === null && !guard) {
        participant.facing = intent.move;
      }
    }
    const { skill, released } = participant.kit;
    const fanned = skill === "fan" && released !== null;
    if (participant.cooldownTicks > 0 && !fanned) continue;
    if (released === null) {
      // With the skill on, a held Space attacks only on release (P1).
      if (skillEnabled(state.params, skill)) {
        if (!intent.attackLatch) continue;
      } else if (!intent.attack && !intent.attackLatch) continue;
    }
    const kit = state.params.dna[participant.dna];
    const damage = participant.damage ?? kit.damage;
    intent.attackLatch = false;
    participant.cooldownTicks = msToTicks(state.params, kit.cooldownMs);
    const dir = participant.facing;
    const reach = fanned ? null : blowReach(state.params, participant);
    const windup = reach === null ? 0 : windupTicks(state.params, participant);
    if (windup > 0) {
      // The blow is fixed now and lands later (arcane duelist spec B-7):
      // the cooldown already runs.
      const struck = blow(state.params, participant, damage);
      const id = state.nextId++;
      participant.kit.windup = {
        id,
        dir,
        impactTick: state.tick + windup,
        damage: struck.damage,
        stunTicks: struck.stunTicks,
        breakGuard: struck.breakGuard === true,
      };
      emit(log, {
        type: "windup",
        participant: participantRef(participant),
        id,
        dir,
        impactTick: state.tick + windup,
      });
      announceStrike(state, log, participant);
      continue;
    }
    announceAttack(state, log, participant);
    if (fanned) {
      fireFan(state, log, participant, released, damage);
      continue;
    }
    if (reach !== null) {
      const struck = blow(state.params, participant, damage);
      strikeLine(state, log, hits, participant, dir, reach, struck);
      continue;
    }
    const cell = neighbor(state.arena, participant.cell, dir);
    if (cell < 0 || isRock(state.arena, cell)) {
      emit(log, {
        type: "missed",
        by: participantRef(participant),
        cell: participant.cell,
        dir,
      });
      continue;
    }
    state.projectiles.push({
      id: state.nextId++,
      owner: participant.id,
      side: participant.side,
      cell,
      dir,
      points: 0,
      // The cell it is born on is the first of its range.
      cellsLeft: kit.range - 1,
      damage,
      cellsPerSecond: kit.projectileCellsPerSecond,
      range: kit.range,
      fan: false,
      riposted: false,
    });
  }
}

/**
 * Stage 5, the projectiles, in id order and after the creeps moved (plan P3).
 * Each one first checks the cell it is on (who walked into the shot), then
 * gains points at its speed and enters the next cells, checking each. It hits
 * the first enemy it finds, vanishes into rock or off the grid, and vanishes
 * when it would go past its range: it stays on its last cell as long as on
 * any other. A guarding triangle that meets it face to face turns a basic
 * shot around, and blocks a fan's or any with the reflection at 0 (kits spec
 * TR-2, TR-5). A shot that vanishes without a hit says so (`missed`, spec
 * L-8), from the last cell it was on.
 */
export function moveProjectiles(
  state: BattleState,
  log: BattleEventLog,
  hits: Hit[],
): void {
  const spent = new Set<Projectile>();
  for (const projectile of state.projectiles) {
    // Whether the shot is over: on a body, or blocked by a guard. One turned
    // around flies on.
    const hit = (): boolean => {
      const target = enemyAt(state, projectile.cell, projectile.side);
      if (target === undefined) return false;
      // A live Parry first (arcane duelist spec B-15, B-17f): the shot ends.
      const { owner, id, dir } = projectile;
      if (parries(state, log, owner, target, id, dir, "projectile")) {
        if (captureShot(state, target, projectile) !== null) {
          emit(log, {
            type: "captured",
            participant: participantRef(target),
            from: refById(state, owner),
            cell: target.cell,
          });
        }
        return true;
      }
      if (target.kit.guard && target.facing === opposite(projectile.dir)) {
        const { reflectPermille } = state.params.kits.guard;
        const from = refById(state, projectile.owner);
        if (!projectile.fan && reflectPermille > 0) {
          // The triangle's shot now, from where it stands, with its full
          // range ahead and its own speed (TR-5, plan P12).
          projectile.dir = opposite(projectile.dir);
          projectile.side = target.side;
          projectile.owner = target.id;
          projectile.damage = Math.floor(
            (projectile.damage * reflectPermille) / 1000,
          );
          projectile.cellsLeft = projectile.range;
          emit(log, {
            type: "reflected",
            participant: participantRef(target),
            from,
            cell: target.cell,
            dir: projectile.dir,
          });
          return false;
        }
        // Stopped on the guard: no hit, so no damage and no clock reset.
        emit(log, {
          type: "blocked",
          participant: participantRef(target),
          from,
          cell: target.cell,
        });
        return true;
      }
      hits.push({
        by: projectile.owner,
        target: target.id,
        damage: projectile.damage,
        dir: projectile.dir,
        ...(projectile.riposted && { kind: "riposte" as const }),
      });
      return true;
    };
    if (hit()) {
      spent.add(projectile);
      continue;
    }
    projectile.points += pointsPerTick(state.params, projectile.cellsPerSecond);
    while (projectile.points >= CELL_COST) {
      projectile.points -= CELL_COST;
      const next = neighbor(state.arena, projectile.cell, projectile.dir);
      if (projectile.cellsLeft === 0 || next < 0 || isRock(state.arena, next)) {
        spent.add(projectile);
        emit(log, {
          type: "missed",
          by: refById(state, projectile.owner),
          cell: projectile.cell,
          dir: projectile.dir,
        });
        break;
      }
      projectile.cell = next;
      projectile.cellsLeft -= 1;
      if (hit()) {
        spent.add(projectile);
        break;
      }
    }
  }
  if (spent.size > 0) {
    state.projectiles = state.projectiles.filter((p) => !spent.has(p));
  }
}

/**
 * Whether `hit` comes from behind its target (arcane duelist spec B-39,
 * B-41): it travels the way the target faces in stage 6.
 */
function fromBehind(
  state: BattleState,
  hit: Hit,
  target: Participant,
): boolean {
  return state.params.backstab.enabled === 1 && hit.dir === target.facing;
}

/**
 * Stage 6, damage and death (spec A-4, A-5). The hits apply in the order they
 * were recorded (melee by attacker id, then projectiles by id), which only
 * decides who is credited with a kill. A blow from behind deals the backstab's
 * multiple, the last one, once (arcane duelist spec B-39..B-43). A blow takes
 * the damage off the target's HP, down to 0; it resets the battle's idle clock
 * (D9, A-4) and the exit count of the target (F-1). A blow on someone already
 * at 0 is lost. A triangle's basic melee blow or Riposte that took HP off a
 * target still standing once every hit is in may open a Shadow Step (B-30,
 * B-31). Then whoever is at 0 leaves the arena, in id order, leaving its
 * carry in a pile where it stands.
 */
export function applyHits(
  state: BattleState,
  log: BattleEventLog,
  hits: readonly Hit[],
): void {
  const killers = new Map<number, number>();
  const steps: Hit[] = [];
  for (const hit of hits) {
    const { by, target: targetId, stunTicks = 0 } = hit;
    const target = findParticipant(state, targetId)!;
    if (target.hp === 0) continue;
    const backstab = fromBehind(state, hit, target);
    const damage = backstab
      ? Math.floor((hit.damage * state.params.backstab.damagePermille) / 1000)
      : hit.damage;
    const dealt = Math.min(damage, target.hp);
    if (dealt > 0 && hit.kind !== undefined) steps.push(hit);
    target.hp -= dealt;
    if (dealt > 0) state.idleTicks = 0;
    target.exitTicks = 0;
    state.totals.find((t) => t.id === by)!.dealt += dealt;
    state.totals.find((t) => t.id === targetId)!.taken += dealt;
    emit(log, {
      type: "hit",
      by: refById(state, by),
      target: participantRef(target),
      damage: dealt,
      hp: target.hp,
      cell: target.cell,
      ...(backstab && { backstab: true }),
    });
    if (target.hp === 0) {
      killers.set(targetId, by);
      continue;
    }
    if (hit.breakGuard && target.kit.guard) {
      emit(log, {
        type: "guardBroken",
        participant: participantRef(target),
        by: refById(state, by),
      });
      dropGuard(state, log, target);
      target.kit.held = 0;
    }
    if (stunTicks > 0) {
      // Two stuns never add up: the longer one stays (spec B-4).
      target.kit.stunTicks = Math.max(target.kit.stunTicks, stunTicks);
      emit(log, {
        type: "stunned",
        by: refById(state, by),
        target: participantRef(target),
        ticks: stunTicks,
        cell: target.cell,
      });
      // A stun cancels a wind-up (arcane duelist spec B-8).
      cancelWindup(log, target, "stun");
    }
  }
  for (const hit of steps) {
    const by = findParticipant(state, hit.by);
    const target = findParticipant(state, hit.target)!;
    if (by === undefined || by.hp === 0 || target.hp === 0) continue;
    openShadowStep(state, by, target.id);
  }
  if (killers.size === 0) return;
  for (const participant of state.participants) {
    if (participant.hp > 0) continue;
    if (carryTotal(participant.carry) > 0) {
      addToPile(state, participant.cell, participant.carry);
    }
    cancelWindup(log, participant, "death");
    depart(state, {
      ...participantRef(participant),
      outcome: "died",
      hp: 0,
      maxHp: participant.maxHp,
      carry: { materia: 0, cristal: 0 },
      tick: log.tick,
    });
    emit(log, {
      type: "died",
      participant: participantRef(participant),
      by: refById(state, killers.get(participant.id)!),
      cell: participant.cell,
    });
  }
  state.participants = state.participants.filter((p) => p.hp > 0);
}
