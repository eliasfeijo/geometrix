// The arena's signals of the attack (spec L-8, plan C6): short-lived marks
// drawn over the battle from the events of each frame, in the page's own
// time (they keep fading while paused). Who attacks pulses; whoever is hit
// flashes, with the damage rising over it; a shot that vanishes without a
// hit leaves a spark where it did. Who dies bursts where it fell, and who
// flees leaves an arrow out of the arena, both with its name (C13). A guard
// that blocks shows a square shield; a Parry a diamond with sparks, and a
// Perfect one a star burst and its word too, never colour alone (arcane
// duelist spec B-17). A Riposte a bright slash and its word; a captured shot
// a small diamond on the triangle (arcane duelist spec B-18, B-23). A Shadow
// Step leaves afterimages from where the triangle was (B-34); a backstab
// puts its word over the damage (B-43).

import type { BattleEvent, BattleParams, Dir, Dna } from "@geometrix/battle";

export type Effect =
  | {
      kind: "attack";
      /** The attacker: the pulse follows it while it is in the arena. */
      id: number;
      side: number;
      dir: Dir;
      melee: boolean;
      at: number;
    }
  | {
      kind: "hit";
      /** The target, drawn where it is; `cell` once it left (it died). */
      id: number;
      cell: number;
      damage: number;
      /** From behind (arcane duelist spec B-43). */
      backstab: boolean;
      at: number;
    }
  | { kind: "miss"; side: number; cell: number; dir: Dir; at: number }
  | {
      /** A shot or a blow stopped on `id`'s guard (B-17d). */
      kind: "block";
      id: number;
      cell: number;
      at: number;
    }
  | {
      /** `id` parried a blow or a shot (B-17); `perfect` in the narrow window. */
      kind: "parry";
      id: number;
      cell: number;
      perfect: boolean;
      at: number;
    }
  | {
      /** `id` pressed to parry too early: that attempt is gone (AD1). */
      kind: "early";
      id: number;
      cell: number;
      at: number;
    }
  | {
      /** A Riposte of `id` towards `dir` (arcane duelist spec B-19, B-29). */
      kind: "riposte";
      id: number;
      dir: Dir;
      riposteKind: "melee" | "projectile";
      at: number;
    }
  | {
      /**
       * `id` stepped from `from` to `cell`, behind its target, facing `dir`
       * (arcane duelist spec B-34).
       */
      kind: "shadowStep";
      id: number;
      from: number;
      cell: number;
      dir: Dir;
      at: number;
    }
  | {
      /** `id` captured a shot on `cell` (arcane duelist spec B-23). */
      kind: "captured";
      id: number;
      cell: number;
      at: number;
    }
  | {
      kind: "death";
      id: number;
      side: number;
      dna: Dna;
      name: string;
      /** Where the blow landed, or its last cell. */
      cell: number;
      at: number;
    }
  | {
      kind: "escape";
      id: number;
      side: number;
      dna: Dna;
      name: string;
      reason: "edge" | "idle";
      /** Its last cell. */
      cell: number;
      at: number;
    };

/** How long each signal stays on the screen, in ms. */
export const EFFECT_MS: Record<Effect["kind"], number> = {
  attack: 300,
  hit: 900,
  miss: 600,
  block: 500,
  parry: 800,
  early: 900,
  riposte: 600,
  shadowStep: 500,
  captured: 1000,
  death: 1400,
  escape: 1400,
};

/**
 * The signals of a frame's events, arrived at `at` (performance.now).
 * `lastCells` has where each creep stood in the frame before (the events of
 * a death or a flight carry no cell): a death is drawn where its blow landed,
 * and else there; one with no cell is left out.
 */
export function effectsOf(
  events: readonly BattleEvent[],
  at: number,
  params: BattleParams,
  lastCells: ReadonlyMap<number, number> = new Map(),
): Effect[] {
  const effects: Effect[] = [];
  const blows = new Map<number, number>();
  for (const event of events) {
    if (event.type === "hit") blows.set(event.target.id, event.cell);
  }
  for (const event of events) {
    if (event.type === "died" || event.type === "escaped") {
      const { id, side, dna, name } = event.participant;
      const cell =
        event.type === "died"
          ? (blows.get(id) ?? lastCells.get(id))
          : lastCells.get(id);
      if (cell === undefined) continue;
      effects.push(
        event.type === "died"
          ? { kind: "death", id, side, dna, name, cell, at }
          : {
              kind: "escape",
              id,
              side,
              dna,
              name,
              reason: event.reason,
              cell,
              at,
            },
      );
      continue;
    }
    if (event.type === "attacked") {
      const kit = params.dna[event.participant.dna];
      effects.push({
        kind: "attack",
        id: event.participant.id,
        side: event.participant.side,
        dir: event.dir,
        melee: kit.projectileCellsPerSecond === 0,
        at,
      });
    } else if (event.type === "hit") {
      effects.push({
        kind: "hit",
        id: event.target.id,
        cell: event.cell,
        damage: event.damage,
        backstab: event.backstab === true,
        at,
      });
    } else if (event.type === "blocked") {
      effects.push({
        kind: "block",
        id: event.participant.id,
        cell: event.cell,
        at,
      });
    } else if (event.type === "parried" || event.type === "perfectParry") {
      effects.push({
        kind: "parry",
        id: event.participant.id,
        cell: event.cell,
        perfect: event.type === "perfectParry",
        at,
      });
    } else if (event.type === "parryBurned") {
      effects.push({
        kind: "early",
        id: event.participant.id,
        cell: event.cell,
        at,
      });
    } else if (event.type === "riposte") {
      effects.push({
        kind: "riposte",
        id: event.participant.id,
        dir: event.dir,
        riposteKind: event.kind,
        at,
      });
    } else if (event.type === "shadowStep") {
      effects.push({
        kind: "shadowStep",
        id: event.participant.id,
        from: event.from,
        cell: event.cell,
        dir: event.dir,
        at,
      });
    } else if (event.type === "captured") {
      effects.push({
        kind: "captured",
        id: event.participant.id,
        cell: event.cell,
        at,
      });
    } else if (event.type === "missed") {
      effects.push({
        kind: "miss",
        side: event.by.side,
        cell: event.cell,
        dir: event.dir,
        at,
      });
    }
  }
  return effects;
}

/** How far along an effect is at `now`: 0 when it starts, 1 when it is over. */
export function effectProgress(effect: Effect, now: number): number {
  return Math.min(1, Math.max(0, (now - effect.at) / EFFECT_MS[effect.kind]));
}

/** The effects still on the screen at `now`. */
export function liveEffects(effects: readonly Effect[], now: number): Effect[] {
  return effects.filter((effect) => effectProgress(effect, now) < 1);
}
