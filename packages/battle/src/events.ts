// Events of the battle (spec D19, plan section 10; ADR-0007): what happened in
// a tick, as structured data, outside the state and its hash. stepBattle
// returns them; the same state and commands give the same list in the same
// order. They are the battle side of the internal contract v0 (ADR-0008 rule
// 8), versioned by BATTLE_VERSION. Who emits each: attacked, hit, missed and died the
// combat (combat.ts); dropped and picked the bag (carry.ts); joined and
// controlChanged the lab's commands (commands.ts); escaped and ended the
// exits (exits.ts).

import type { Dir } from "./arena.ts";
import type { Dna } from "./params.ts";
import type {
  BattleState,
  Carry,
  Controller,
  Outcome,
  Participant,
  Pile,
} from "./state.ts";

/** A participant as events name it: those who leave the arena leave the state. */
export type ParticipantRef = {
  id: number;
  side: number;
  dna: Dna;
  name: string;
};

/** How a participant ended the battle (spec F-3). */
export type Result = {
  participant: ParticipantRef;
  outcome: Outcome | "won";
  hp: number;
  /** The setup's max HP (junction spec D9): the params no longer have it. */
  maxHp: number;
  carry: Carry;
  dealt: number;
  taken: number;
};

/** What an event says, without its place in the tick. */
export type BattleEventBody =
  | {
      /**
       * An attack going out, or a wound-up blow landing (arcane duelist spec
       * B-10): then `windup` is the wind-up's id.
       */
      type: "attacked";
      participant: ParticipantRef;
      dir: Dir;
      windup?: number;
    }
  | {
      /**
       * A melee blow starting to wind up (arcane duelist spec B-7, B-10): it
       * lands in `dir` at `impactTick`, unless cancelled.
       */
      type: "windup";
      participant: ParticipantRef;
      id: number;
      dir: Dir;
      impactTick: number;
    }
  | {
      /**
       * A wind-up that will not land (arcane duelist spec B-8): its owner
       * dodged, was stunned or died first.
       */
      type: "windupCancelled";
      participant: ParticipantRef;
      id: number;
      /**
       * `parry`: its owner parried a blow first (arcane duelist B-17);
       * `riposte`: its owner's Riposte went out first (R21).
       */
      reason: "dodge" | "stun" | "death" | "parry" | "riposte";
    }
  | {
      /**
       * A threat of `from` parried by `participant` (arcane duelist spec
       * B-15, B-17): no hit. `perfectParry` when the press was in the
       * Perfect window. `threat` is the wind-up's or the projectile's id.
       */
      type: "parried" | "perfectParry";
      participant: ParticipantRef;
      from: ParticipantRef;
      threat: number;
      kind: "melee" | "projectile";
      cell: number;
    }
  | {
      /**
       * A Riposte of `participant` (arcane duelist spec B-19, B-29), towards
       * `dir`: a melee blow on `target`, or the captured shot sent back.
       */
      type: "riposte";
      participant: ParticipantRef;
      kind: "melee" | "projectile";
      dir: Dir;
    }
  | {
      /**
       * A Shadow Step of `participant` (arcane duelist spec B-34): from
       * `from` to `cell`, right behind `target`, facing `dir` (the target's
       * facing). No dash goes with it.
       */
      type: "shadowStep";
      participant: ParticipantRef;
      target: ParticipantRef;
      from: number;
      cell: number;
      dir: Dir;
    }
  | {
      /** `participant` holding the parried shot of `from` (B-23). */
      type: "captured";
      participant: ParticipantRef;
      from: ParticipantRef;
      cell: number;
    }
  | {
      /**
       * A press of `participant` made before the window of the threat it
       * chose: that attempt is burned and the threat cannot be parried any
       * more (arcane duelist spec B-13; AD1: the screen says the press came
       * too early). `threat` is the wind-up's or the projectile's id.
       */
      type: "parryBurned";
      participant: ParticipantRef;
      threat: number;
      cell: number;
    }
  | {
      /**
       * A charged strike going out (kits spec D18), after its `attacked`;
       * a tap emits none. `chargePermille`: how full the bar was.
       */
      type: "strike";
      participant: ParticipantRef;
      dir: Dir;
      chargePermille: number;
    }
  | {
      /** The square's charge starting (kits spec D18): walking, bar held. */
      type: "charge";
      participant: ParticipantRef;
      dir: Dir;
    }
  | {
      /**
       * A straight charge of `participant` ending with no blow (arcane
       * duelist B-58d): let go, bumped, stunned or rooted.
       */
      type: "chargeEnded";
      participant: ParticipantRef;
      reason: "release" | "bump" | "stun" | "root";
    }
  | {
      /** The guard going up or coming down (kits spec D18). */
      type: "guard";
      participant: ParticipantRef;
      up: boolean;
    }
  | {
      /**
       * A shot or a melee blow of `from` stopped on a guard, without damage
       * (D18; arcane duelist spec B-17d).
       */
      type: "blocked";
      participant: ParticipantRef;
      from: ParticipantRef;
      cell: number;
    }
  | {
      /** A charged strike of `by` breaking a guard (SQ-6, D18). */
      type: "guardBroken";
      participant: ParticipantRef;
      by: ParticipantRef;
    }
  | {
      /**
       * A guard turning a shot of `from` around (TR-5, D18): it now flies
       * `dir` as `participant`'s.
       */
      type: "reflected";
      participant: ParticipantRef;
      from: ParticipantRef;
      cell: number;
      dir: Dir;
    }
  | {
      /** The fan going out (D18), after its `attacked`. */
      type: "fan";
      participant: ParticipantRef;
      dir: Dir;
      range: number;
    }
  | {
      /** A dash starting (D18). */
      type: "dodge";
      participant: ParticipantRef;
      dir: Dir;
    }
  | {
      /** The charge running into an enemy: its strike goes out (D18). */
      type: "collision";
      participant: ParticipantRef;
      target: ParticipantRef;
    }
  | {
      /** A blow's stun on the target's walk, `ticks` long. */
      type: "stunned";
      by: ParticipantRef;
      target: ParticipantRef;
      ticks: number;
      cell: number;
    }
  | {
      type: "hit";
      by: ParticipantRef;
      target: ParticipantRef;
      /** HP taken off: the attacker's damage, down to what the target had. */
      damage: number;
      hp: number;
      /** Where the target stands when the blow lands. */
      cell: number;
      /**
       * From behind: the damage is the backstab's multiple (arcane duelist
       * spec B-43). Absent otherwise.
       */
      backstab?: true;
    }
  | {
      /**
       * A shot that vanished without hitting anyone (spec L-8): into rock or
       * off the grid, or past its range. `cell` is the last one it was on
       * (the shooter's, when the cell in front was already rock), and `dir`
       * the way it flew.
       */
      type: "missed";
      by: ParticipantRef;
      cell: number;
      dir: Dir;
    }
  | {
      /** `cell`: where it fell, its load left there as a pile. */
      type: "died";
      participant: ParticipantRef;
      by: ParticipantRef | null;
      cell: number;
    }
  | { type: "dropped"; participant: ParticipantRef; carry: Carry; cell: number }
  | { type: "picked"; participant: ParticipantRef; carry: Carry; cell: number }
  | { type: "joined"; participant: ParticipantRef; cell: number }
  | {
      /**
       * `cell`: where it stood when it left, which the junction maps back to
       * the world (junction spec D7).
       */
      type: "escaped";
      participant: ParticipantRef;
      reason: "edge" | "idle";
      hp: number;
      carry: Carry;
      cell: number;
    }
  | {
      type: "controlChanged";
      participant: ParticipantRef;
      controller: Controller;
    }
  | {
      type: "ended";
      winnerSide: number | null;
      results: Result[];
      /** What stays in the arena, for the world at the junction (spec F-3). */
      piles: Pile[];
    };

export type BattleEvent = BattleEventBody & {
  /** The tick being stepped (the state's tick before the step). */
  tick: number;
  /** Position in the tick's list. */
  index: number;
};

/** The events of the tick being stepped, in emission order. */
export type BattleEventLog = { tick: number; events: BattleEvent[] };

export function createEventLog(tick: number): BattleEventLog {
  return { tick, events: [] };
}

export function emit(log: BattleEventLog, body: BattleEventBody): void {
  log.events.push({ ...body, tick: log.tick, index: log.events.length });
}

export function participantRef(
  participant: Pick<Participant, "id" | "side" | "dna" | "name">,
): ParticipantRef {
  return {
    id: participant.id,
    side: participant.side,
    dna: participant.dna,
    name: participant.name,
  };
}

/**
 * Who participant `id` is, in the arena or gone: a projectile outlives its
 * owner, and its hit still names it.
 */
export function refById(state: BattleState, id: number): ParticipantRef {
  const who =
    state.participants.find((p) => p.id === id) ??
    state.departed.find((d) => d.id === id);
  if (who === undefined) throw new Error(`no participant ${id} ever`);
  return participantRef(who);
}
