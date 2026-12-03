// The battle state (plan section 5): plain JSON only, arrays ordered by id, ids
// from `nextId`, never reused (spec S-3). stepBattle mutates it in place.

import type { Arena, Dir } from "./arena.ts";
import type { Gambit } from "./gambits.ts";
import type { BattleParams, Dna, Reaction, Skill } from "./params.ts";
import type { RngState } from "./rng.ts";

/**
 * Bumped when the same log starts giving another result (plan section 11).
 * Snapshots and logs of another version are refused.
 */
export const BATTLE_VERSION = 15;

export type Carry = { materia: number; cristal: number };

export type Controller = "gambits" | "human";

/**
 * What the creep keeps doing until told otherwise (plan P4): walk towards
 * `move` while it is not null, attack whenever the cooldown allows while
 * `attack`. `attackLatch` fires the next possible attack once, even if the key
 * was already released; `drop` and `pickup` act on the next tick. `bag` is
 * the bag key held (Q or E), which only matters at the end of the countdown
 * (spec S-4): there, what is held acts and what was asked and let go is gone.
 */
export type Intent = {
  move: Dir | null;
  attack: boolean;
  attackLatch: boolean;
  drop: boolean;
  pickup: boolean;
  bag: Bag | null;
};

/** The bag key held: drop (Q) or pick up (E). */
export type Bag = "drop" | "pickup";

/**
 * A melee blow winding up (arcane duelist spec B-6..B-9, plan section 4):
 * fixed at its start, with what it carries from the bar released then. It
 * lands in `dir` at `impactTick`, unless a dodge, a stun or death cancels it.
 * `id` comes from the battle's `nextId`.
 */
export type Windup = {
  id: number;
  dir: Dir;
  impactTick: number;
  damage: number;
  stunTicks: number;
  breakGuard: boolean;
};

/**
 * One Parry attempt against one threat (arcane duelist spec B-13, R6, R7):
 * `threat` is the wind-up's or the projectile's id. A live attempt parries
 * the threat when it reaches the triangle frontally; a burned one never
 * does. Either way the threat is never selected again by this triangle.
 */
export type ParryAttempt = { threat: number; live: boolean; perfect: boolean };

/**
 * A parried shot held by the triangle (arcane duelist spec B-23): what it
 * carried, with `dir` the direction it came in.
 */
export type CapturedShot = {
  owner: number;
  side: number;
  damage: number;
  cellsPerSecond: number;
  range: number;
  dir: Dir;
};

/**
 * The one follow-up a participant holds (arcane duelist spec B-50, plan
 * section 4): a melee Riposte against `target`, a captured shot to send
 * back, a Shadow Step behind `target` (B-30), or, right after a step, the
 * instant blow a press makes (owner, AD2). Live while the state's tick
 * is below `expiresTick`; the newest replaces the older.
 */
export type Opportunity =
  | { kind: "melee"; target: number; expiresTick: number }
  | { kind: "projectile"; shot: CapturedShot; expiresTick: number }
  | { kind: "shadowStep"; target: number; expiresTick: number }
  | { kind: "shadowStrike"; expiresTick: number };

/**
 * The follow-ups a press takes (B-45): the two Ripostes and the blow after a
 * Shadow Step.
 */
export type Riposte = Exclude<Opportunity, { kind: "shadowStep" }>;

/** A creep's kit in this battle (kits plan section 4). */
export type Kit = {
  /**
   * The main skill, resolved by the setup from the DNA (spec D21, plan P11):
   * what the held Space does. The rules branch on it, never on the DNA.
   */
  skill: Skill;
  /** Ticks since Space went down, while it is held; 0 when not held. */
  pressed: number;
  /** The bar: ticks held while the kit was ready, up to its length. */
  held: number;
  /** The square: ticks walked while holding (the charge's limit). */
  charged: number;
  /**
   * The locked course of a straight charge running (arcane duelist spec R25),
   * or null.
   */
  chargeDir: Dir | null;
  /**
   * The charge's collision used the hold up: until the bar fills again, a
   * release does nothing.
   */
  spent: boolean;
  /** Ticks of walking the stun still stops. */
  stunTicks: number;
  /**
   * Ticks of walking a Shadow Step's root still stops (arcane duelist spec
   * R23): no step, but the turn, the attack, the guard and the dodge stay.
   */
  rootTicks: number;
  /** The dash in flight: direction and cells left, or null. */
  dash: { dir: Dir; cellsLeft: number } | null;
  guard: boolean;
  dodgeCooldownTicks: number;
  /** The guard's or the fan's; the strike uses the attack's cooldown. */
  skillCooldownTicks: number;
  /** The bar released this tick, for the skill; null when none goes out. */
  released: number | null;
  /** The melee blow winding up, or null (arcane duelist spec B-6). */
  windup: Windup | null;
  /**
   * Space went down this tick with an `attackOnce` while it was up (arcane
   * duelist spec B-11): a press shorter than a tick, or the AI's tap. Read
   * and cleared by stage 3a; false between ticks.
   */
  press: boolean;
  /**
   * Space came up this tick on a hold stage 3a had counted (arcane duelist
   * spec R19): stage 3a lets go of that hold before any new press of the
   * same tick, so a release and a press inside one tick both count. Read
   * and cleared by stage 3a; false between ticks.
   */
  letGo: boolean;
  /**
   * This hold's press made a live Parry attempt (B-16) or a Riposte (B-45):
   * released as a tap, it fires nothing. Cleared with the hold.
   */
  parryPress: boolean;
  /** The Parry attempts, by threat id, while their threats last (B-13). */
  attempts: ParryAttempt[];
  /** The follow-up open to a press, or null (B-18, B-23, B-50). */
  opportunity: Opportunity | null;
  /**
   * The Riposte this tick's press took (B-45): set by stage 3a, carried out
   * and cleared by stage 3b; null between ticks.
   */
  riposting: Riposte | null;
};

export type Participant = {
  id: number;
  side: number;
  name: string;
  dna: Dna;
  /** Index of the cell in the arena. */
  cell: number;
  facing: Dir;
  /** Current HP, 1..maxHp while it is in the arena. */
  hp: number;
  /** From the setup: the world owns max HP and capacity (junction spec D9). */
  maxHp: number;
  carry: Carry;
  /** The most the carry may hold, from the setup (junction spec D9). */
  capacity: number;
  /** The setup's own damage, when it has one (junction D14). */
  damage?: number;
  controller: Controller;
  /** Replaced whole, never mutated in place (like the sim's rules). */
  gambits: Gambit[];
  /** How fast the gambits react, from the setup (spec D20). */
  reaction: Reaction;
  intent: Intent;
  kit: Kit;
  /** Progress towards the next cell, in CELL_COST units (plan P2). */
  movePoints: number;
  cooldownTicks: number;
  /**
   * Consecutive ticks on an exit cell without moving, acting or being hit
   * (spec D7, as revised at R's C4).
   */
  exitTicks: number;
  ai: { nextDecisionTick: number; target: number | null };
};

/**
 * A side and the entry stretch it uses. Side ids are 0, 1, …; a side that
 * joins later takes the first stretch with no living participants (plan
 * section 8), so the stretch is not always the side's own number.
 */
export type Side = { id: number; entry: number };

export type Projectile = {
  id: number;
  owner: number;
  side: number;
  cell: number;
  dir: Dir;
  points: number;
  cellsLeft: number;
  damage: number;
  /**
   * The shooter's speed and full range, carried by the shot: a reflection
   * changes its owner (kits plan P12).
   */
  cellsPerSecond: number;
  range: number;
  /** One of the fan's three: a guard only blocks it (TR-2). */
  fan: boolean;
  /** Sent back by a Riposte: no Parry captures it again (B-29a). */
  riposted: boolean;
};

/** What lies on a cell; one pile per cell, which does not block it. */
export type Pile = {
  id: number;
  cell: number;
  materia: number;
  cristal: number;
};

export type Outcome = "died" | "escapedEdge" | "escapedIdle";

/** Who left the arena, and how (spec F-3). */
export type Departure = {
  id: number;
  side: number;
  name: string;
  dna: Dna;
  outcome: Outcome;
  hp: number;
  /** The setup's max HP, so the result can show HP against it. */
  maxHp: number;
  carry: Carry;
  tick: number;
};

/** Damage dealt and taken by a participant, for the result (spec F-3). */
export type Totals = { id: number; dealt: number; taken: number };

export type BattleState = {
  battleVersion: number;
  params: BattleParams;
  arena: Arena;
  rng: RngState;
  /** Ticks stepped so far. */
  tick: number;
  nextId: number;
  sides: Side[];
  participants: Participant[];
  projectiles: Projectile[];
  piles: Pile[];
  departed: Departure[];
  totals: Totals[];
  /**
   * The battle's idle clock (spec D9): fighting ticks since the last blow that
   * took HP off anyone. It starts at the end of the countdown; whoever joins
   * does not reset it.
   */
  idleTicks: number;
  ended: { tick: number; winnerSide: number | null } | null;
};

/**
 * The escape count starts over (spec D7, owner at R's C4): whatever a creep
 * does on the ring, moving, turning or acting, as a blow on it does.
 */
export function restartEscape(participant: Participant): void {
  participant.exitTicks = 0;
}

export function carryTotal(carry: Carry): number {
  return carry.materia + carry.cristal;
}

/** Records who left the arena, keeping `departed` ordered by id (spec S-3). */
export function depart(state: BattleState, departure: Departure): void {
  state.departed.push(departure);
  state.departed.sort((a, b) => a.id - b.id);
}

export function findParticipant(
  state: BattleState,
  id: number,
): Participant | undefined {
  return state.participants.find((p) => p.id === id);
}
