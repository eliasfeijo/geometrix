// The rules of the next battle as the admin's panel edits them (M2 combat mode
// spec D20, D35; plan section 7.3, note 6): the lab's kit switches, the
// wind-ups, the shadow step's root, the countdown, the inactivity clock and
// each difficulty's decision time. Pure: each returns the whole battle params,
// which go to the room (setParams) and are checked there.

import type { BattleParams, Reaction } from "@geometrix/battle";
import {
  KIT_SWITCH_LABELS,
  KIT_SWITCH_NEEDS,
  switchedParams,
  type KitSwitch,
  type KitSwitches,
  type WindupDna,
} from "../lab/kit-switches.ts";

export const COUNTDOWN_CHOICES = [1000, 2000, 3000, 4000, 5000] as const;
export const IDLE_CHOICES = [15000, 20000, 30000, 45000, 60000] as const;

/** The offered values, and the current one when a file brought another. */
export function choicesWith(
  choices: readonly number[],
  current: number,
): number[] {
  return [...new Set([...choices, current])].sort((a, b) => a - b);
}

/** Where each of the lab's switches stands in some params. */
export function switchesOf(p: BattleParams): KitSwitches {
  const { kits } = p;
  return {
    dodge: kits.dodge.enabled === 1,
    strike: kits.strike.enabled === 1,
    guard: kits.guard.enabled === 1,
    fan: kits.fan.enabled === 1,
    reflect: kits.guard.reflectPermille > 0,
    parry: kits.parry.enabled === 1,
    riposte: kits.riposte.enabled === 1,
    shadowStep: kits.shadowStep.enabled === 1,
    backstab: p.backstab.enabled === 1,
    blockMelee: kits.guard.blocksMelee === 1,
    triangleMelee: p.dna.triangle.projectileCellsPerSecond === 0,
    straightCharge: kits.strike.straight === 1,
  };
}

/**
 * The reflection and the triangle's shot have numbers behind their switches:
 * turning them back takes the ones the room started with. Null when the room
 * started without them.
 */
function restored(
  params: BattleParams,
  start: BattleParams,
  key: KitSwitch,
  on: boolean,
): BattleParams | null {
  if (key === "reflect" && on) {
    const { reflectPermille } = start.kits.guard;
    if (reflectPermille === 0) return null;
    const guard = { ...params.kits.guard, reflectPermille };
    return { ...params, kits: { ...params.kits, guard } };
  }
  if (key === "triangleMelee" && !on) {
    const { projectileCellsPerSecond, range } = start.dna.triangle;
    if (projectileCellsPerSecond === 0) return null;
    const triangle = {
      ...params.dna.triangle,
      projectileCellsPerSecond,
      range,
    };
    return { ...params, dna: { ...params.dna, triangle } };
  }
  return params;
}

/** Why a switch cannot be changed now, or null. */
export function switchBlocked(
  params: BattleParams,
  start: BattleParams,
  key: KitSwitch,
): string | null {
  const need = KIT_SWITCH_NEEDS[key];
  if (need !== undefined && !switchesOf(params)[need]) {
    return `pede ${KIT_SWITCH_LABELS[need]}`;
  }
  if (restored(params, start, key, !switchesOf(params)[key]) === null) {
    return "as regras da sala não têm os números: importe um arquivo";
  }
  return null;
}

export function withSwitch(
  params: BattleParams,
  start: BattleParams,
  key: KitSwitch,
  on: boolean,
): BattleParams {
  const base = restored(params, start, key, on);
  if (base === null) return params;
  return switchedParams(base, { ...switchesOf(base), [key]: on });
}

export function withWindup(
  params: BattleParams,
  dna: WindupDna,
  windupMs: number,
): BattleParams {
  return {
    ...params,
    dna: { ...params.dna, [dna]: { ...params.dna[dna], windupMs } },
  };
}

export function withRoot(params: BattleParams, rootMs: number): BattleParams {
  const shadowStep = { ...params.kits.shadowStep, rootMs };
  return { ...params, kits: { ...params.kits, shadowStep } };
}

export function withCountdown(
  params: BattleParams,
  countdownMs: number,
): BattleParams {
  return { ...params, start: { ...params.start, countdownMs } };
}

export function withIdle(
  params: BattleParams,
  timeoutMs: number,
): BattleParams {
  return { ...params, inactivity: { ...params.inactivity, timeoutMs } };
}

export function withReaction(
  params: BattleParams,
  reaction: Reaction,
  decisionMs: number,
): BattleParams {
  const timing = { ...params.ai[reaction], decisionMs };
  return { ...params, ai: { ...params.ai, [reaction]: timing } };
}

/** An imported file's contents, or null when it is not a params object. */
export function paramsFile(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export const paramsFileName = (code: string) => `sala-${code}-params.json`;
