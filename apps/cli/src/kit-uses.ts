// The kits in the harness (M2 kits spec H-1, plan P9): `--kits on,off` forces
// every switch of the battle params, and each battle counts how often each
// creep used each of its DNA's kits. The arcane duelist's moves count too
// (F5): wind-ups and their impacts, blocks, Parries (Perfect, early), Ripostes,
// Shadow Steps and backstabs, and a straight charge ending with no blow.
// `--kits` forces the Parry, the Riposte, the Shadow Step and the backstab
// as the other switches; the lance (deprecated), the guard's melee block,
// the straight charge and the wind-ups stay as the params have them.

import {
  DNAS,
  type BattleEvent,
  type BattleParams,
  type BattleState,
  type Dna,
} from "@geometrix/battle";

/** `params`: the file's own switches (a variant file isolates one). */
export type KitsMode = "on" | "off" | "params";

export const KITS_LABELS: Record<KitsMode, string> = {
  on: "kits ligados",
  off: "kits desligados",
  params: "kits como nos params",
};

/** `params` with every kit switch forced to `mode`. */
export function withKits(params: BattleParams, mode: KitsMode): BattleParams {
  if (mode === "params") return params;
  const enabled = mode === "on" ? 1 : 0;
  const { kits } = params;
  return {
    ...params,
    kits: {
      ...kits,
      dodge: { ...kits.dodge, enabled },
      strike: { ...kits.strike, enabled },
      guard: { ...kits.guard, enabled },
      lance: { ...kits.lance, enabled },
      fan: { ...kits.fan, enabled },
      parry: { ...kits.parry, enabled },
      riposte: { ...kits.riposte, enabled },
      shadowStep: { ...kits.shadowStep, enabled },
    },
    backstab: { ...params.backstab, enabled },
  };
}

export type Use =
  | "strike"
  | "charge"
  | "chargeEnded"
  | "guard"
  | "riposte"
  | "fan"
  | "dodge"
  | "windup"
  | "impact"
  | "block"
  | "parry"
  | "perfect"
  | "burned"
  | "shadowStep"
  | "backstab";

/** The kits each DNA has to use. */
const DNA_USES: Record<Dna, readonly Use[]> = {
  square: [
    "strike",
    "charge",
    "dodge",
    "chargeEnded",
    "windup",
    "impact",
    "backstab",
  ],
  triangle: [
    "guard",
    "riposte",
    "dodge",
    "windup",
    "impact",
    "block",
    "parry",
    "perfect",
    "burned",
    "shadowStep",
    "backstab",
  ],
  circle: ["fan", "dodge", "backstab"],
};

/** The rows of the arcane duelist, left out of a report where they never happen. */
const DUELIST_USES: readonly Use[] = [
  "chargeEnded",
  "windup",
  "impact",
  "block",
  "parry",
  "perfect",
  "burned",
  "shadowStep",
  "backstab",
];

const USE_LABELS: Record<Use, string> = {
  strike: "golpe carregado",
  charge: "investida",
  guard: "guarda",
  riposte: "riposta",
  fan: "leque",
  dodge: "esquiva",
  chargeEnded: "investida sem golpe",
  windup: "golpe preparado",
  impact: "golpe preparado que chegou",
  block: "bloqueia golpe",
  parry: "apara",
  perfect: "apara perfeito",
  burned: "aperta cedo",
  shadowStep: "passo sombrio",
  backstab: "golpe pelas costas",
};

const DNA_NAMES: Record<Dna, string> = {
  square: "quadrado",
  triangle: "triângulo",
  circle: "círculo",
};

/** A creep's kit uses in one battle, and how long it was in the fight. */
export type CreepUses = {
  dna: Dna;
  uses: Partial<Record<Use, number>>;
  /** Fighting ticks (past the countdown) until it left or the battle ended. */
  ticks: number;
};

/** The uses an event is, credited to its `participant`. */
function useOf(event: BattleEvent): Use[] {
  switch (event.type) {
    case "strike":
    case "charge":
    case "fan":
    case "dodge":
    case "riposte":
    case "windup":
    case "shadowStep":
    case "chargeEnded":
      return [event.type];
    case "guard":
      return event.up ? ["guard"] : [];
    case "attacked":
      return event.windup === undefined ? [] : ["impact"];
    case "blocked":
      return ["block"];
    case "parried":
      return ["parry"];
    case "perfectParry":
      return ["parry", "perfect"];
    case "parryBurned":
      return ["burned"];
    default:
      return [];
  }
}

/** Counts a battle's kit uses from its events, tick by tick. */
export function countUses(state: BattleState) {
  const countdown =
    (state.params.start.countdownMs * state.params.tick.ticksPerSecond) / 1000;
  const creeps = new Map<number, CreepUses & { left: boolean }>(
    state.participants.map((p) => [
      p.id,
      { dna: p.dna, uses: {}, ticks: 0, left: false },
    ]),
  );
  const until = (creep: { ticks: number }) => {
    creep.ticks = Math.max(0, state.tick - countdown);
  };
  return {
    /** The events of the step just taken. */
    add(events: readonly BattleEvent[]): void {
      for (const event of events) {
        // A backstab is the attacker's, whatever its DNA.
        if (event.type === "hit" && event.backstab === true) {
          const by = creeps.get(event.by.id);
          if (by !== undefined) by.uses.backstab = (by.uses.backstab ?? 0) + 1;
        }
        if (!("participant" in event)) continue;
        const creep = creeps.get(event.participant.id);
        if (creep === undefined) continue;
        if (event.type === "died" || event.type === "escaped") {
          until(creep);
          creep.left = true;
          continue;
        }
        for (const use of useOf(event)) {
          creep.uses[use] = (creep.uses[use] ?? 0) + 1;
        }
      }
    },
    result(): CreepUses[] {
      return [...creeps.values()].map(({ left, ...creep }) => {
        if (!left) until(creep);
        return creep;
      });
    },
  };
}

/** Over this long in the fight, a battle counts for the use criterion. */
const LONG_SECONDS = 10;

/**
 * The report's table (spec section 7, "the AI uses the kits"): per DNA and
 * kit, the uses per creep per battle, and the share of the battles where a
 * creep of the DNA fought more than 10 s in which it used the kit.
 */
export function usesTable(
  battles: readonly (readonly CreepUses[])[],
  ticksPerSecond: number,
): string {
  const rows = [
    "| DNA | Kit | Usos por creep por batalha | Batalhas de mais de 10 s com uso |",
    "|---|---|---|---|",
  ];
  const happened = (use: Use) =>
    battles.some((battle) => battle.some((c) => (c.uses[use] ?? 0) > 0));
  for (const dna of DNAS) {
    for (const use of DNA_USES[dna]) {
      // A K+ report keeps its old rows when none of these happened.
      if (DUELIST_USES.includes(use) && !happened(use)) continue;
      let creeps = 0;
      let total = 0;
      let long = 0;
      let used = 0;
      for (const battle of battles) {
        const mine = battle.filter((c) => c.dna === dna);
        creeps += mine.length;
        for (const c of mine) total += c.uses[use] ?? 0;
        const fought = mine.filter(
          (c) => c.ticks > LONG_SECONDS * ticksPerSecond,
        );
        if (fought.length === 0) continue;
        long += 1;
        if (fought.some((c) => (c.uses[use] ?? 0) > 0)) used += 1;
      }
      const mean = creeps === 0 ? "—" : (total / creeps).toFixed(2);
      const share =
        long === 0 ? "—" : `${Math.round((used * 100) / long)}% de ${long}`;
      rows.push(
        `| ${DNA_NAMES[dna]} | ${USE_LABELS[use]} | ${mean} | ${share} |`,
      );
    }
  }
  return rows.join("\n");
}
