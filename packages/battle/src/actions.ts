// The gambits actions (spec D14, plan section 9). Each one turns a decision
// into the participant's commands for the tick, the same vocabulary as the
// human's (spec G-2), or says it cannot be done now (null), and the next rule
// is tried. The intent they set lasts until the next decision (plan P12).
//
// The ones that stop somewhere never stop on the exit ring (only flee aims
// there; a pile on the ring is still picked up).
//
//   attack        go until the target is aligned within range, then face it
//                 and fire; melee: until next to it; one step short of the
//                 line, wait half the time (see lineUp); ranged, the way
//                 goes around the cells a melee enemy reaches (meleeReach)
//   approach      go next to the target, then stand facing it
//   keepDistance  stand aligned with the target between range − 1 and range,
//                 and fire from there; back off when it comes closer; lines
//                 up as attack does, around the melee reach too
//   dodge         with the dash ready, dash to where no incoming projectile
//                 passes; else step to such a cell (`dashOnly`: no step);
//                 `toward`/`away`: dash nearer to or farther from a target
//   charge        (the strike's kit) walk to the target holding Space, so
//                 that the collision strikes; next to it with a full bar,
//                 release
//   guard         (the guard's) face a coming projectile and hold while one
//                 comes at the face
//   parry         (the guard's, with the Parry on) face the threat with the
//                 earliest impact and tap once its window is open; against
//                 a wind-up wait for it, facing it, never tapping early
//   riposte       press when the slot holds a Riposte or the blow after a
//                 Shadow Step that has a target in front
//   shadowStep    the double tap towards the target of an open Shadow Step
//   fan           (the fan's) go where the target is in one of the three
//                 lanes, holding, and release once the bar's range reaches it
//
// The three hold and release by decisions (plan P2): `attack: true` is Space
// down, and any later decision without it is the release.
//
//   protect       stand next to the most wounded ally, on the side of the
//                 enemy nearest to it; there, fire at that enemy if aligned
//   flee          go to the nearest exit cell and stay
//   drop          leave the whole carry here
//   pickup        go to the nearest pile and pick it up

import {
  alignedDir,
  clearLine,
  DIRS,
  exitCells,
  isExit,
  isRock,
  neighbor,
  opposite,
  rockStepsFrom,
  type Dir,
} from "./arena.ts";
import { BESIDE } from "./combat.ts";
import { dodgeIssue, type BattleCommand } from "./commands.ts";
import type { Action, Condition, Target } from "./gambits.ts";
import {
  isStraight,
  parry,
  riposte,
  shadowStep,
  runStraightCharge,
} from "./duelist-actions.ts";
import { barTicks, byBar, skillEnabled } from "./kits.ts";
import {
  alignedCells,
  dangerCells,
  hpBelow,
  incomingShots,
  pickTarget,
  stepsTo,
  towards,
  meleeReach,
  type Mind,
} from "./mind.ts";
import { msToTicks, type Skill } from "./params.ts";
import { nextInt } from "./rng.ts";
import { carryTotal } from "./state.ts";
import type { ViewParticipant } from "./view.ts";

type Commands = BattleCommand[] | null;

function still(mind: Mind): BattleCommand[] {
  return [{ type: "intent", id: mind.self.id, move: null, attack: false }];
}

function go(mind: Mind, dir: Dir): BattleCommand[] {
  return [{ type: "intent", id: mind.self.id, move: dir, attack: false }];
}

/**
 * Turn to `dir` and attack: keep firing until the next decision, or, with a
 * skill on the held Space (which then only releases), one tap: the basic
 * attack, as soon as it is ready (kits spec D15).
 */
function fire(mind: Mind, dir: Dir): BattleCommand[] {
  const { id } = mind.self;
  const face: BattleCommand = { type: "face", id, dir };
  if (!skillEnabled(mind.state.params, mind.participant.kit.skill)) {
    return [face, { type: "intent", id, move: null, attack: true }];
  }
  return [
    face,
    { type: "intent", id, move: null, attack: false },
    { type: "attackOnce", id },
  ];
}

/** Space held, walking towards `move` or standing: the kit's hold. */
function hold(mind: Mind, move: Dir | null): BattleCommand {
  return { type: "intent", id: mind.self.id, move, attack: true };
}

const face = (mind: Mind, dir: Dir): BattleCommand => ({
  type: "face",
  id: mind.self.id,
  dir,
});

/** Whether self's main skill is `skill`, and on. */
function has(mind: Mind, skill: Skill): boolean {
  return (
    mind.participant.kit.skill === skill &&
    skillEnabled(mind.state.params, skill)
  );
}

/** Walk towards `goals`; at one of them, `there` decides. */
function reach(
  mind: Mind,
  goals: readonly number[],
  there: () => Commands,
): Commands {
  const way = towards(mind, goals);
  if (way === null) return null;
  return way === "here" ? there() : go(mind, way);
}

/**
 * Line up a shot at `target` from `goals`, and fire from there. One step
 * short of the line, it waits instead half the time (one rng call): two
 * shooters that both step into the other's row swap rows forever when the
 * gap is odd, and the one that waits lets the other walk into its line.
 */
function lineUp(
  mind: Mind,
  target: ViewParticipant,
  goals: readonly number[],
): Commands {
  const ranged = mind.kit.projectileCellsPerSecond !== 0;
  const way = towards(mind, goals, ranged ? meleeReach(mind) : null);
  if (way === null) return null;
  if (way === "here") return fireAt(mind, target);
  const next = neighbor(mind.state.arena, mind.self.cell, way);
  if (goals.includes(next) && nextInt(mind.state.rng, 2) === 0) {
    return still(mind);
  }
  return go(mind, way);
}

/**
 * The cells an action may stop on: in the grid and off the exit ring, where
 * standing a while would escape (spec D7). Only flee aims at the ring.
 */
function standable(mind: Mind, cells: readonly number[]): number[] {
  return cells.filter((cell) => cell >= 0 && !isExit(mind.state.arena, cell));
}

/** Fire at `target` if it is aligned within range from where self stands. */
function fireAt(mind: Mind, target: ViewParticipant): Commands {
  const dir = alignedDir(
    mind.state.arena,
    mind.self.cell,
    target.cell,
    mind.kit.range,
  );
  return dir === null ? null : fire(mind, dir);
}

function attack(mind: Mind, by: Target): Commands {
  const target = pickTarget(mind, by);
  if (target === null) return null;
  const goals = standable(
    mind,
    alignedCells(mind, target.cell, mind.kit.range),
  );
  return lineUp(mind, target, goals);
}

function approach(mind: Mind, by: Target): Commands {
  const target = pickTarget(mind, by);
  if (target === null) return null;
  const { arena } = mind.state;
  const next = DIRS.map((dir) => neighbor(arena, target.cell, dir));
  return reach(mind, standable(mind, next), () => {
    const dir = alignedDir(arena, mind.self.cell, target.cell, 1)!;
    return [{ type: "face", id: mind.self.id, dir }, ...still(mind)];
  });
}

function keepDistance(mind: Mind, by: Target): Commands {
  const target = pickTarget(mind, by);
  if (target === null) return null;
  const { range } = mind.kit;
  // Where the lines out of the target are cut short by rock, the band does
  // not exist: then anywhere aligned will do.
  let goals = standable(
    mind,
    alignedCells(mind, target.cell, range, Math.max(range - 1, 1)),
  );
  if (goals.length === 0) {
    goals = standable(mind, alignedCells(mind, target.cell, range));
  }
  return lineUp(mind, target, goals);
}

/**
 * The charge (SQ-3, SQ-4). It starts with the attack ready and the target
 * not next to self (there the basic attack does); once holding, it walks
 * into the target, whose collision strikes, or releases next to it with a
 * full bar, or with no way to it left.
 */
function charge(mind: Mind, by: Target): Commands {
  if (!has(mind, "strike")) return null;
  if (isStraight(mind)) return runStraightCharge(mind, by);
  const { arena, params } = mind.state;
  const { kit } = mind.participant;
  const holding = kit.pressed > 0 && !kit.spent;
  // The strike goes by the attack's cooldown (SQ-5).
  if (!holding && mind.self.cooldownTicks > 1) return null;
  const target = pickTarget(mind, by);
  if (target === null) return null;
  const next = alignedDir(arena, mind.self.cell, target.cell, 1);
  if (next !== null) {
    if (!holding) return null;
    if (kit.held >= barTicks(params, "strike")) {
      return [face(mind, next), ...still(mind)];
    }
    return [face(mind, next), hold(mind, next)];
  }
  const around = DIRS.map((dir) => neighbor(arena, target.cell, dir));
  const way = towards(mind, standable(mind, around));
  if (way === null || way === "here") return holding ? still(mind) : null;
  return [hold(mind, way)];
}

/**
 * The guard (TR-1, TR-2): against the nearest coming shot, face it and hold;
 * up, keep it while a shot comes at the face. Any other decision releases.
 */
function guard(mind: Mind): Commands {
  if (!has(mind, "guard")) return null;
  const { kit } = mind.participant;
  const shots = incomingShots(mind);
  if (kit.guard) {
    const front = opposite(mind.self.facing);
    return shots.some((s) => s.dir === front) ? [hold(mind, null)] : null;
  }
  if (kit.skillCooldownTicks > 0) return null;
  const { width } = mind.state.arena;
  const distance = (cell: number) =>
    Math.abs((cell % width) - (mind.self.cell % width)) +
    Math.abs(Math.floor(cell / width) - Math.floor(mind.self.cell / width));
  const shot = drawSmallest(mind, shots, (s) => distance(s.cell));
  if (shot === undefined) return null;
  return [face(mind, opposite(shot.dir)), hold(mind, null)];
}

/**
 * The distance at which a fan from `from` towards `dir` meets `target`, 1
 * being the cell in front or a front diagonal, or null (CI-2).
 */
function fanDistance(
  mind: Mind,
  from: number,
  dir: Dir,
  target: number,
): number | null {
  const { arena, params } = mind.state;
  const front = neighbor(arena, from, dir);
  if (front < 0) return null;
  const sides = BESIDE[dir].map((side) => neighbor(arena, front, side));
  for (const start of [front, ...sides]) {
    if (start < 0 || isRock(arena, start)) continue;
    if (start === target) return 1;
    const lane = clearLine(arena, start, dir, params.kits.fan.maxRange - 1);
    const at = lane.indexOf(target);
    if (at >= 0) return at + 2;
  }
  return null;
}

/** The cells a fan reaches `target` from: its lanes walked backwards. */
function fanSpots(mind: Mind, target: number): number[] {
  const { arena, params } = mind.state;
  const spots = new Set<number>();
  for (const dir of DIRS) {
    const back = opposite(dir);
    const lane = [
      target,
      ...clearLine(arena, target, back, params.kits.fan.maxRange - 1),
    ];
    for (const side of [null, ...BESIDE[dir]]) {
      for (const start of lane) {
        const front =
          side === null ? start : neighbor(arena, start, opposite(side));
        if (front < 0) continue;
        const from = neighbor(arena, front, back);
        if (from >= 0 && !isRock(arena, from)) spots.add(from);
      }
    }
  }
  return [...spots];
}

/**
 * The fan (CI-1, CI-2): hold on the way to a cell the target is in a lane
 * from, and release there once the bar's range reaches it, past the tap.
 */
function fan(mind: Mind, by: Target): Commands {
  if (!has(mind, "fan")) return null;
  const { params } = mind.state;
  const { kit } = mind.participant;
  if (kit.skillCooldownTicks > 0) return null;
  const target = pickTarget(mind, by);
  if (target === null) return null;
  const goals = standable(mind, fanSpots(mind, target.cell));
  const way = towards(mind, goals, meleeReach(mind));
  if (way === null) return null;
  if (way !== "here") return [hold(mind, way)];
  const aims = DIRS.flatMap((dir) => {
    const distance = fanDistance(mind, mind.self.cell, dir, target.cell);
    return distance === null ? [] : [{ dir, distance }];
  });
  const aim = drawSmallest(mind, aims, (a) => a.distance)!;
  const { minRange, maxRange } = params.kits.fan;
  const range = byBar(minRange, maxRange, kit.held, barTicks(params, "fan"));
  const ready =
    kit.held > msToTicks(params, params.kits.tapMs) && range >= aim.distance;
  const space: BattleCommand = ready ? still(mind)[0]! : hold(mind, null);
  return [face(mind, aim.dir), space];
}

/** One of `list` (non-empty): drawn by the rng when there is more than one. */
function draw<T>(mind: Mind, list: readonly T[]): T {
  return list.length === 1
    ? list[0]!
    : list[nextInt(mind.state.rng, list.length)]!;
}

/** Whether a creep may step onto `cell`: in the grid, no rock, nobody on it. */
function free(mind: Mind, cell: number): boolean {
  return (
    cell >= 0 && mind.state.arena.rock[cell] === 0 && !mind.occupied.has(cell)
  );
}

/** Where a dash towards `dir` would stop, or self's cell if it cannot move. */
function dashLanding(mind: Mind, dir: Dir): number {
  let cell = mind.self.cell;
  for (let i = 0; i < mind.state.params.kits.dodge.cells; i++) {
    const next = neighbor(mind.state.arena, cell, dir);
    if (!free(mind, next)) break;
    cell = next;
  }
  return cell;
}

const distance = (width: number, a: number, b: number) =>
  Math.abs((a % width) - (b % width)) +
  Math.abs(Math.floor(a / width) - Math.floor(b / width));

/**
 * The dash as a move of the attack (R F8a): with it ready, dash to where the
 * target is nearer (`toward`, only from beyond the dash's reach plus one, so it
 * never overshoots into the target) or farther (`away`), off the danger cells;
 * otherwise nothing, and the next rule is tried.
 */
function dashAlong(mind: Mind, by: Target, closer: boolean): Commands {
  if (dodgeIssue(mind.state, mind.participant) !== null) return null;
  const target = pickTarget(mind, by);
  if (target === null) return null;
  const { width } = mind.state.arena;
  const from = mind.self.cell;
  const now = distance(width, from, target.cell);
  const reach = mind.state.params.kits.dodge.cells;
  if (closer && now < reach + 2) return null;
  const danger = dangerCells(mind);
  const options = DIRS.flatMap((dir) => {
    const landing = dashLanding(mind, dir);
    if (
      landing === from ||
      danger.has(landing) ||
      isExit(mind.state.arena, landing)
    ) {
      return [];
    }
    const after = distance(width, landing, target.cell);
    return (closer ? after < now : after > now) ? [{ dir, after }] : [];
  });
  const pick = drawSmallest(mind, options, (o) =>
    closer ? o.after : -o.after,
  );
  if (pick === undefined) return null;
  return [{ type: "dodge", id: mind.self.id, dir: pick.dir }, ...still(mind)];
}

function dodge(
  mind: Mind,
  action: Extract<Action, { type: "dodge" }>,
): Commands {
  const { params } = mind.state;
  const guarded = action.toward ?? action.away ?? action.moves;
  if (guarded !== undefined && params.gambits.dashMoves === 0) return null;
  if (action.toward !== undefined) return dashAlong(mind, action.toward, true);
  if (action.away !== undefined) return dashAlong(mind, action.away, false);
  const dashOnly = action.dashOnly === true;
  const danger = dangerCells(mind);
  const from = mind.self.cell;
  if (!danger.has(from)) return null;
  if (dodgeIssue(mind.state, mind.participant) === null) {
    const dashes = DIRS.filter((dir) => !danger.has(dashLanding(mind, dir)));
    if (dashes.length > 0) {
      const dir = draw(mind, dashes);
      return [{ type: "dodge", id: mind.self.id, dir }, ...still(mind)];
    }
  }
  if (dashOnly) return null;
  const safe = DIRS.filter((dir) => {
    const cell = neighbor(mind.state.arena, from, dir);
    return free(mind, cell) && !danger.has(cell);
  });
  return safe.length === 0 ? null : go(mind, draw(mind, safe));
}

/** The first of `list` with the smallest `key`, ties drawn by the rng. */
function drawSmallest<T>(
  mind: Mind,
  list: readonly T[],
  key: (t: T) => number,
) {
  let best: T[] = [];
  let bestKey = 0;
  for (const item of list) {
    const k = key(item);
    if (best.length === 0 || k < bestKey) {
      best = [item];
      bestKey = k;
    } else if (k === bestKey) {
      best.push(item);
    }
  }
  if (best.length <= 1) return best[0];
  return best[nextInt(mind.state.rng, best.length)];
}

/**
 * The ally to protect: the most wounded (by share of HP) among those the
 * rule's condition names (allyHpBelow), or among all allies.
 */
function wardOf(mind: Mind, when: Condition): ViewParticipant | undefined {
  let allies = mind.allies;
  if (when.type === "allyHpBelow") {
    allies = allies.filter((a) => {
      const steps = stepsTo(mind, a.cell);
      return hpBelow(a, when.permille) && steps >= 0 && steps <= when.cells;
    });
  }
  // Share of HP in per mille, floored: close enough to rank the wounded.
  return drawSmallest(mind, allies, (a) => Math.floor((a.hp * 1000) / a.maxHp));
}

function protect(mind: Mind, when: Condition): Commands {
  const ward = wardOf(mind, when);
  if (ward === undefined) return null;
  const { arena } = mind.state;
  const fromWard = rockStepsFrom(arena, ward.cell);
  const reachable = mind.enemies.filter((e) => fromWard[e.cell]! >= 0);
  const enemy = drawSmallest(mind, reachable, (e) => fromWard[e.cell]!);
  if (enemy === undefined) return null;
  // The ward's neighbours nearest to the enemy: the cells that stand between.
  const fromEnemy = rockStepsFrom(arena, enemy.cell);
  const around = DIRS.map((dir) => neighbor(arena, ward.cell, dir));
  const sides = standable(mind, around).filter(
    (cell) =>
      fromEnemy[cell]! >= 0 &&
      (cell === mind.self.cell || !mind.occupied.has(cell)),
  );
  if (sides.length === 0) return null;
  const nearest = Math.min(...sides.map((cell) => fromEnemy[cell]!));
  const goals = sides.filter((cell) => fromEnemy[cell] === nearest);
  return reach(mind, goals, () => fireAt(mind, enemy) ?? still(mind));
}

function flee(mind: Mind): Commands {
  return reach(mind, exitCells(mind.state.arena), () => still(mind));
}

function drop(mind: Mind): Commands {
  if (carryTotal(mind.self.carry) === 0) return null;
  // On the ring the bag stays: dropping would start the escape over, and
  // there is nothing left to run faster for.
  if (isExit(mind.state.arena, mind.self.cell)) return null;
  return [{ type: "drop", id: mind.self.id }];
}

function pickup(mind: Mind): Commands {
  if (carryTotal(mind.self.carry) >= mind.self.capacity) return null;
  const piles = mind.view.piles.map((p) => p.cell);
  return reach(mind, piles, () => [
    ...still(mind),
    { type: "pickup", id: mind.self.id },
  ]);
}

/** The commands of `action` for this tick, or null if it cannot be done. */
export function actionCommands(
  mind: Mind,
  action: Action,
  when: Condition,
): Commands {
  switch (action.type) {
    case "attack":
      return attack(mind, action.target);
    case "approach":
      return approach(mind, action.target);
    case "keepDistance":
      return keepDistance(mind, action.target);
    case "dodge":
      return dodge(mind, action);
    case "charge":
      return charge(mind, action.target);
    case "guard":
      return guard(mind);
    case "parry":
      return parry(mind);
    case "riposte":
      return riposte(mind);
    case "shadowStep":
      return shadowStep(mind);
    case "fan":
      return fan(mind, action.target);
    case "protect":
      return protect(mind, when);
    case "flee":
      return flee(mind);
    case "drop":
      return drop(mind);
    case "pickup":
      return pickup(mind);
  }
}
