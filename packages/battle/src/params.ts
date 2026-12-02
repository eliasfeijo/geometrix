// Battle parameters (M2 laboratório spec section 6, plan section 3). Values
// live in params/battle.json, never in code. Every leaf is a non-negative
// integer: durations in milliseconds, multiples of one tick; speeds in cells
// per second; modifiers in per mille. Same format as the sim's params
// (ADR-0008 rule 3), but its own schema: the battle does not import the sim.

export const DNAS = ["square", "triangle", "circle"] as const;
export type Dna = (typeof DNAS)[number];

/**
 * How fast a participant under the gambits reacts (spec D20): the difficulty
 * of the AI, chosen per participant in the setup.
 */
export const REACTIONS = ["easy", "normal", "hard"] as const;
export type Reaction = (typeof REACTIONS)[number];

/**
 * Movement points per cell (plan P2), as the sim's CELL_COST: a creep gains
 * `cellsPerSecond × CELL_COST ÷ ticksPerSecond` points per tick, so it has to
 * be divisible by the tick rate.
 */
export const CELL_COST = 6000;

type Leaf = { readonly min: number };
type Schema = { readonly [key: string]: Leaf | Schema };

const nonNegative: Leaf = { min: 0 };
const positive: Leaf = { min: 1 };

/**
 * The combat kit of a DNA (spec D6). `projectileCellsPerSecond` 0 is a melee
 * attack: it hits the cell in front (plan section 3). Max HP and capacity are
 * not here: they are the world's, and each participant's setup carries them
 * (junction spec D9). `windupMs` (arcane duelist spec B-6, R2): how long a
 * melee blow winds up before it lands; 0 lands it at once.
 */
const dna = {
  damage: positive,
  range: positive,
  cooldownMs: positive,
  cellsPerSecond: positive,
  projectileCellsPerSecond: nonNegative,
  windupMs: nonNegative,
} as const;

/** One level of the AI's reaction time (spec D20, plan P12). */
const reaction = {
  decisionMs: positive,
  decisionJitterMs: nonNegative,
} as const;

/** A DNA's main skill, what its held Space does (kits spec D21, plan P11). */
export type Skill = "strike" | "guard" | "fan";

/** Which skill each DNA has: the GDD's mapping, not a balancing number. */
export const SKILL_OF: Record<Dna, Skill> = {
  square: "strike",
  triangle: "guard",
  circle: "fan",
};

/**
 * The kits, one block per ability (kits spec D1, D21; plan section 3).
 * `enabled` is 0 or 1: an ability switched off leaves the battle as it was
 * before the kits.
 */
const kits = {
  /** Space released within this is a tap, past it a hold (spec B-2). */
  tapMs: positive,
  dodge: {
    enabled: nonNegative,
    cells: positive,
    fullLoadCooldownPermille: positive,
    cooldownMs: { square: positive, triangle: positive, circle: positive },
  },
  /** The charged strike and the charge. */
  strike: {
    enabled: nonNegative,
    barMs: positive,
    fullDamagePermille: positive,
    tapStunMs: nonNegative,
    fullStunMs: nonNegative,
    breakGuardPermille: nonNegative,
    chargeSpeedPermille: positive,
    chargeMaxMs: positive,
    /**
     * 0 or 1 (arcane duelist spec R25, section 5.11): the straight charge, a
     * locked run with no time limit, that speeds up to
     * `straightSpeedPermille` of the walk after `straightRampMs`.
     */
    straight: nonNegative,
    straightSpeedPermille: positive,
    straightRampMs: positive,
  },
  /**
   * `blocksMelee` 0 or 1 (arcane duelist spec B-17d, R5): a raised guard also
   * blocks a frontal melee blow that does not break it.
   */
  guard: {
    enabled: nonNegative,
    barMs: positive,
    cooldownMs: nonNegative,
    reflectPermille: nonNegative,
    blocksMelee: nonNegative,
  },
  fan: {
    enabled: nonNegative,
    barMs: positive,
    minRange: positive,
    maxRange: positive,
    cooldownMs: nonNegative,
  },
  /**
   * The triangle's Parry (arcane duelist spec section 5.3): the windows end
   * on the impact tick; a projectile is a threat when its predicted impact
   * is within `projectileThreatMs`.
   */
  parry: {
    enabled: nonNegative,
    windowMs: positive,
    perfectWindowMs: positive,
    projectileThreatMs: positive,
  },
  /** The Ripostes after a Parry (spec sections 5.4, 5.5). */
  riposte: {
    enabled: nonNegative,
    windowMs: positive,
    meleeDamagePermille: positive,
    projectileDamagePermille: positive,
    projectileSpeedPermille: positive,
    projectileRangePermille: positive,
  },
  /**
   * The step behind the target after a hit (spec section 5.6, R22: a
   * teleport, with no reach). After a step,
   * a press within `strikeWindowMs` is an instant basic blow (owner, AD2);
   * 0 leaves the press as it is. The target cannot walk for `rootMs` from
   * the step (R23, a hypothesis); 0 roots nothing.
   */
  shadowStep: {
    enabled: nonNegative,
    windowMs: positive,
    strikeWindowMs: nonNegative,
    rootMs: nonNegative,
  },
} as const;

const schema = {
  tick: { ticksPerSecond: positive },
  /**
   * The countdown at the start of a battle (spec D21, S-4): everyone stands
   * still and may only turn. 0 starts the fight at once.
   */
  start: { countdownMs: nonNegative },
  dna: { square: dna, triangle: dna, circle: dna },
  kits,
  /**
   * A hit from behind (arcane duelist spec section 5.7): a global rule, not
   * a kit, applied once per hit as the last multiplier.
   */
  backstab: { enabled: nonNegative, damagePermille: positive },
  /** A full bag slows the creep by this much (spec D8), linearly with the load. */
  carry: { fullBrakePermille: nonNegative },
  /** Time on an exit cell, without being hit, to escape (spec D7). */
  exit: { dwellMs: positive },
  /** Time without dealing or taking damage before fleeing (spec D9). */
  inactivity: { timeoutMs: positive },
  /**
   * The gambits decide every `decisionMs` ± `decisionJitterMs` (plan P12),
   * by the participant's reaction (spec D20).
   */
  ai: { easy: reaction, normal: reaction, hard: reaction },
  /**
   * `meleeBerthSteps`: a ranged action's way keeps this many steps (around
   * rock) from a melee enemy when it can (checkpoint C12: the corner bait);
   * 0 turns it off.
   */
  gambits: {
    maxRules: positive,
    meleeBerthSteps: nonNegative,
    /** The nearest a straight charge starts from (arcane duelist R26). */
    chargeMinCells: positive,
    /**
     * 0 or 1: the AI's dash moves (R F8a): the presets' `toward` and `away`
     * dodges and the square's dash out of a shot; off, those rules pass.
     */
    dashMoves: nonNegative,
  },
  limits: { maxSides: positive, maxPerSide: positive },
} as const satisfies Schema;

type FromSchema<S> = {
  readonly [K in keyof S]: S[K] extends Leaf ? number : FromSchema<S[K]>;
};

export type BattleParams = FromSchema<typeof schema>;
export type DnaParams = BattleParams["dna"]["square"];

/** Arenas mark entry stretches with the digits 1 to 4 (plan section 4). */
const MAX_ARENA_SIDES = 4;

export class BattleParamsError extends Error {
  readonly issues: readonly string[];
  constructor(issues: readonly string[]) {
    super(`invalid battle params:\n- ${issues.join("\n- ")}`);
    this.name = "BattleParamsError";
    this.issues = issues;
  }
}

function isLeaf(node: Leaf | Schema): node is Leaf {
  return typeof node.min === "number";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkNode(
  node: Schema,
  value: unknown,
  path: string,
  issues: string[],
): void {
  if (!isRecord(value)) {
    issues.push(`${path || "params"}: expected an object`);
    return;
  }
  for (const key of Object.keys(node).sort()) {
    const child = node[key]!;
    const childPath = path ? `${path}.${key}` : key;
    const childValue = value[key];
    if (childValue === undefined) {
      issues.push(`${childPath}: missing`);
    } else if (isLeaf(child)) {
      if (!Number.isSafeInteger(childValue)) {
        issues.push(`${childPath}: expected an integer`);
      } else if ((childValue as number) < child.min) {
        issues.push(`${childPath}: must be >= ${child.min}`);
      }
    } else {
      checkNode(child, childValue, childPath, issues);
    }
  }
  for (const key of Object.keys(value).sort()) {
    if (!(key in node)) issues.push(`${path ? `${path}.` : ""}${key}: unknown`);
  }
}

function checkKits(k: BattleParams["kits"], issues: string[]): void {
  const switches = [
    "dodge",
    "strike",
    "guard",
    "fan",
    "parry",
    "riposte",
    "shadowStep",
  ] as const;
  for (const name of switches) {
    if (k[name].enabled > 1)
      issues.push(`kits.${name}.enabled: must be 0 or 1`);
  }
  for (const name of ["strike", "guard", "fan"] as const) {
    if (k.tapMs >= k[name].barMs) {
      issues.push(`kits.tapMs: must be shorter than kits.${name}.barMs`);
    }
  }
  const { strike, fan, dodge, parry, riposte, shadowStep } = k;
  if (k.guard.blocksMelee > 1) {
    issues.push("kits.guard.blocksMelee: must be 0 or 1");
  }
  if (strike.fullDamagePermille < 1000) {
    issues.push("kits.strike.fullDamagePermille: must be >= 1000");
  }
  if (strike.chargeSpeedPermille < 1000) {
    issues.push("kits.strike.chargeSpeedPermille: must be >= 1000");
  }
  if (strike.straight > 1) {
    issues.push("kits.strike.straight: must be 0 or 1");
  }
  if (strike.straightSpeedPermille < 1000) {
    issues.push("kits.strike.straightSpeedPermille: must be >= 1000");
  }
  if (strike.tapStunMs > strike.fullStunMs) {
    issues.push("kits.strike.tapStunMs: must be <= kits.strike.fullStunMs");
  }
  if (strike.breakGuardPermille > 1000) {
    issues.push("kits.strike.breakGuardPermille: must be <= 1000");
  }
  if (dodge.fullLoadCooldownPermille < 1000) {
    issues.push("kits.dodge.fullLoadCooldownPermille: must be >= 1000");
  }
  if (fan.minRange > fan.maxRange) {
    issues.push("kits.fan.minRange: must be <= kits.fan.maxRange");
  }
  if (parry.perfectWindowMs > parry.windowMs) {
    issues.push("kits.parry.perfectWindowMs: must be <= kits.parry.windowMs");
  }
  if (riposte.enabled === 1 && parry.enabled !== 1) {
    issues.push("kits.riposte.enabled: requires kits.parry.enabled");
  }
  if (shadowStep.enabled === 1 && dodge.enabled !== 1) {
    issues.push("kits.shadowStep.enabled: requires kits.dodge.enabled");
  }
}

function checkConsistency(p: BattleParams, issues: string[]): void {
  const { ticksPerSecond } = p.tick;
  if (1000 % ticksPerSecond !== 0) {
    issues.push("tick.ticksPerSecond: must divide 1000 (durations are in ms)");
    return;
  }
  if (CELL_COST % ticksPerSecond !== 0) {
    issues.push(`tick.ticksPerSecond: must divide CELL_COST (${CELL_COST})`);
  }
  // A returned shot that floors to no speed would never move nor end.
  const { projectileSpeedPermille } = p.kits.riposte;
  for (const d of DNAS) {
    const speed = p.dna[d].projectileCellsPerSecond;
    if (speed > 0 && speed * projectileSpeedPermille < 1000) {
      issues.push(
        `kits.riposte.projectileSpeedPermille: returns dna.${d}'s shot with no speed`,
      );
    }
  }
  const tickMs = 1000 / ticksPerSecond;
  const durations: [string, number][] = [
    ...DNAS.map((d): [string, number] => [
      `dna.${d}.cooldownMs`,
      p.dna[d].cooldownMs,
    ]),
    ...DNAS.map((d): [string, number] => [
      `dna.${d}.windupMs`,
      p.dna[d].windupMs,
    ]),
    ["start.countdownMs", p.start.countdownMs],
    ["kits.tapMs", p.kits.tapMs],
    ...DNAS.map((d): [string, number] => [
      `kits.dodge.cooldownMs.${d}`,
      p.kits.dodge.cooldownMs[d],
    ]),
    ["kits.strike.barMs", p.kits.strike.barMs],
    ["kits.strike.tapStunMs", p.kits.strike.tapStunMs],
    ["kits.strike.fullStunMs", p.kits.strike.fullStunMs],
    ["kits.strike.chargeMaxMs", p.kits.strike.chargeMaxMs],
    ["kits.strike.straightRampMs", p.kits.strike.straightRampMs],
    ["kits.guard.barMs", p.kits.guard.barMs],
    ["kits.guard.cooldownMs", p.kits.guard.cooldownMs],
    ["kits.fan.barMs", p.kits.fan.barMs],
    ["kits.fan.cooldownMs", p.kits.fan.cooldownMs],
    ["kits.parry.windowMs", p.kits.parry.windowMs],
    ["kits.parry.perfectWindowMs", p.kits.parry.perfectWindowMs],
    ["kits.parry.projectileThreatMs", p.kits.parry.projectileThreatMs],
    ["kits.riposte.windowMs", p.kits.riposte.windowMs],
    ["kits.shadowStep.windowMs", p.kits.shadowStep.windowMs],
    ["kits.shadowStep.strikeWindowMs", p.kits.shadowStep.strikeWindowMs],
    ["kits.shadowStep.rootMs", p.kits.shadowStep.rootMs],
    ["exit.dwellMs", p.exit.dwellMs],
    ["inactivity.timeoutMs", p.inactivity.timeoutMs],
    ...REACTIONS.flatMap((r): [string, number][] => [
      [`ai.${r}.decisionMs`, p.ai[r].decisionMs],
      [`ai.${r}.decisionJitterMs`, p.ai[r].decisionJitterMs],
    ]),
  ];
  for (const [path, ms] of durations) {
    if (ms % tickMs !== 0) {
      issues.push(`${path}: must be a multiple of one tick (${tickMs} ms)`);
    }
  }
  // The next decision is at least one tick away.
  for (const r of REACTIONS) {
    if (p.ai[r].decisionJitterMs >= p.ai[r].decisionMs) {
      issues.push(
        `ai.${r}.decisionJitterMs: must be smaller than ai.${r}.decisionMs`,
      );
    }
  }
  checkKits(p.kits, issues);
  if (p.backstab.enabled > 1) {
    issues.push("backstab.enabled: must be 0 or 1");
  }
  if (p.gambits.dashMoves > 1) {
    issues.push("gambits.dashMoves: must be 0 or 1");
  }
  // A full bag slows, it never stops the creep (spec D8).
  if (p.carry.fullBrakePermille >= 1000) {
    issues.push("carry.fullBrakePermille: must be < 1000");
  }
  if (p.limits.maxSides < 2 || p.limits.maxSides > MAX_ARENA_SIDES) {
    issues.push(`limits.maxSides: must be between 2 and ${MAX_ARENA_SIDES}`);
  }
}

/** Validates untrusted input (e.g. parsed JSON) and returns typed params. */
export function parseBattleParams(input: unknown): BattleParams {
  const issues: string[] = [];
  checkNode(schema, input, "", issues);
  if (issues.length === 0) checkConsistency(input as BattleParams, issues);
  if (issues.length > 0) throw new BattleParamsError(issues);
  return input as BattleParams;
}

/** A duration from the params in ticks (exact: checkConsistency). */
export function msToTicks(params: BattleParams, ms: number): number {
  return (ms * params.tick.ticksPerSecond) / 1000;
}

/** Movement points a creep or projectile gains per tick at full speed. */
export function pointsPerTick(
  params: BattleParams,
  cellsPerSecond: number,
): number {
  return (cellsPerSecond * CELL_COST) / params.tick.ticksPerSecond;
}

/** Ticks of the countdown at the start of a battle (spec D21, S-4). */
export function countdownTicks(params: BattleParams): number {
  return msToTicks(params, params.start.countdownMs);
}
