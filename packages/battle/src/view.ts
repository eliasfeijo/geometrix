// The battle view (plan sections 9, 13): what the lab's page renders and what
// the gambits decide on. There is no fog in a battle (spec D3), so it is the
// whole arena; it leaves out what only the simulation needs (the rng, the
// intents, the movement points, the AI's memory). It is a copy: the AI
// decides every participant on the view of the start of stage 2, so one
// decision never sees another's turn, and the worker can post it as is.

import { clearLine, opposite, type Dir } from "./arena.ts";
import { blowReach } from "./combat.ts";
import { chargeMaxTicks, straightCharge } from "./kits.ts";
import { countdownTicks, type Dna, type Reaction } from "./params.ts";
import { projectileEntry } from "./parry.ts";
import { shadowStepLanding, type Landing } from "./shadow-step.ts";
import {
  findParticipant,
  type BattleState,
  type Carry,
  type Controller,
  type Participant,
  type Pile,
} from "./state.ts";

export type ViewParticipant = {
  id: number;
  side: number;
  name: string;
  dna: Dna;
  cell: number;
  facing: Dir;
  hp: number;
  maxHp: number;
  carry: Carry;
  capacity: number;
  controller: Controller;
  /** How fast the gambits react for it (spec D20). */
  reaction: Reaction;
  cooldownTicks: number;
  /** Ticks on an exit cell without being hit (the escape count, spec L-8). */
  exitTicks: number;
  /** What the screens draw and the gambits read of the kit (plan section 9). */
  kit: ViewKit;
};

export type ViewKit = {
  /** Ticks in the bar; its length is the skill's `barMs`. */
  held: number;
  guard: boolean;
  stunTicks: number;
  /** Ticks a Shadow Step still roots it (arcane duelist spec R23). */
  rootTicks: number;
  dashing: boolean;
  dodgeCooldownTicks: number;
  skillCooldownTicks: number;
  charging: boolean;
  /**
   * The locked course of a straight charge running (R25); left out when
   * there is none, to keep every frame's kit short.
   */
  chargeDir?: Dir;
  /**
   * The threats its Parry has attempted, live or burned (B-13): their ids,
   * comma separated, in order; left out when there are none. A string, so
   * the kit still compares by value in the network's delta (an array would
   * differ every tick).
   */
  attempts?: string;
  /** The melee blow winding up, or null (arcane duelist spec B-7). */
  windup: ViewWindup | null;
  /**
   * The follow-up open now, or null (arcane duelist spec B-50): a Riposte to
   * a press, or a Shadow Step to a dodge.
   */
  opportunity: ViewOpportunity | null;
};

/**
 * A follow-up as the screens draw it and the gambits read it (B-53): the
 * melee Riposte's target, the way and damage a captured shot would go back
 * with, the Shadow Step's target (B-30) and where a step would land, or the
 * instant blow after a step (owner, AD2).
 */
export type ViewOpportunity =
  | { kind: "melee"; target: number; expiresTick: number }
  | { kind: "projectile"; dir: Dir; damage: number; expiresTick: number }
  | {
      kind: "shadowStep";
      target: number;
      expiresTick: number;
      /** Where a step would land now, or null: a dodge then (R22). */
      landing: Landing | null;
    }
  | { kind: "shadowStrike"; expiresTick: number };

/**
 * A wind-up as the screens draw it and the gambits read it (arcane duelist
 * spec B-7, B-53): the locked direction, the tick it lands on and the cells
 * it threatens, the clear line within the blow's reach.
 */
export type ViewWindup = {
  id: number;
  dir: Dir;
  impactTick: number;
  cells: number[];
};

export type ViewProjectile = {
  id: number;
  owner: number;
  side: number;
  cell: number;
  dir: Dir;
  cellsLeft: number;
  /**
   * What a Parry's timing needs of the shot (B-12): its speed, the tick it
   * enters its next cell and the movement points it keeps after that. Both
   * change only when it enters a cell, so a shot costs no frame bytes in
   * between.
   */
  cellsPerSecond: number;
  entryTick: number;
  entryPoints: number;
  /** One of a fan's lanes, or a shot a Riposte sent back: no Parry takes it. */
  fan: boolean;
  riposted: boolean;
};

export type BattleView = {
  tick: number;
  /**
   * Ticks of the start countdown still to go before the fight (spec D21):
   * the next step fights when it is 0.
   */
  countdownTicks: number;
  /**
   * The battle's idle clock (spec D9, L-8): fighting ticks since the last blow
   * that took HP. For the page; the gambits do not read it.
   */
  idleTicks: number;
  participants: ViewParticipant[];
  projectiles: ViewProjectile[];
  piles: Pile[];
  ended: { tick: number; winnerSide: number | null } | null;
};

function viewWindup(
  state: BattleState,
  participant: Participant,
): ViewWindup | null {
  const { windup } = participant.kit;
  if (windup === null) return null;
  const reach = blowReach(state.params, participant) ?? 0;
  return {
    id: windup.id,
    dir: windup.dir,
    impactTick: windup.impactTick,
    cells: clearLine(state.arena, participant.cell, windup.dir, reach),
  };
}

/**
 * The slot as a press could still take it: one whose window is over is
 * discarded at the start of the next tick (spec section 5.0), so the view
 * after the step that ended it, the screens' last, no longer shows it.
 */
function viewOpportunity(
  state: BattleState,
  participant: Participant,
): ViewOpportunity | null {
  const { opportunity } = participant.kit;
  if (opportunity === null || opportunity.expiresTick <= state.tick) {
    return null;
  }
  if (opportunity.kind === "shadowStep") {
    const target = findParticipant(state, opportunity.target);
    return {
      ...opportunity,
      landing:
        target === undefined
          ? null
          : shadowStepLanding(state, participant, target),
    };
  }
  if (opportunity.kind !== "projectile") return { ...opportunity };
  const { shot, expiresTick } = opportunity;
  const { projectileDamagePermille } = state.params.kits.riposte;
  return {
    kind: "projectile",
    dir: opposite(shot.dir),
    damage: Math.floor((shot.damage * projectileDamagePermille) / 1000),
    expiresTick,
  };
}

export function battleView(state: BattleState): BattleView {
  return {
    tick: state.tick,
    countdownTicks: Math.max(0, countdownTicks(state.params) - state.tick),
    idleTicks: state.idleTicks,
    participants: state.participants.map((p) => ({
      id: p.id,
      side: p.side,
      name: p.name,
      dna: p.dna,
      cell: p.cell,
      facing: p.facing,
      hp: p.hp,
      maxHp: p.maxHp,
      carry: { materia: p.carry.materia, cristal: p.carry.cristal },
      capacity: p.capacity,
      controller: p.controller,
      reaction: p.reaction,
      cooldownTicks: p.cooldownTicks,
      exitTicks: p.exitTicks,
      kit: {
        held: p.kit.held,
        guard: p.kit.guard,
        stunTicks: p.kit.stunTicks,
        rootTicks: p.kit.rootTicks,
        dashing: p.kit.dash !== null,
        dodgeCooldownTicks: p.kit.dodgeCooldownTicks,
        skillCooldownTicks: p.kit.skillCooldownTicks,
        charging: straightCharge(state.params)
          ? p.kit.chargeDir !== null
          : p.kit.held > 0 &&
            p.kit.charged > 0 &&
            p.kit.charged < chargeMaxTicks(state.params),
        ...(p.kit.chargeDir !== null && { chargeDir: p.kit.chargeDir }),
        ...(p.kit.attempts.length > 0 && {
          attempts: p.kit.attempts.map((a) => a.threat).join(","),
        }),
        windup: viewWindup(state, p),
        opportunity: viewOpportunity(state, p),
      },
    })),
    projectiles: state.projectiles.map((p) => ({
      id: p.id,
      owner: p.owner,
      side: p.side,
      cell: p.cell,
      dir: p.dir,
      cellsLeft: p.cellsLeft,
      cellsPerSecond: p.cellsPerSecond,
      ...projectileEntry(state, p),
      fan: p.fan,
      riposted: p.riposted,
    })),
    piles: state.piles.map((p) => ({ ...p })),
    ended: state.ended === null ? null : { ...state.ended },
  };
}
