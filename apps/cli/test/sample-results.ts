// The fixed sample of battles behind the "off is today" fixtures (kits spec
// H-2, plan P6; arcane duelist plan section 8): the `battle verify` sample
// plus a slice of the sweep, on the fixed test params and the fixed HP and
// capacity below, so balancing does not move it. One line per battle: the
// winner, the ticks, then each participant's result.

import { readFileSync } from "node:fs";
import {
  createBattle,
  parseBattleParams,
  stepBattle,
  type BattleParams,
  type BattleSetup,
  type Dna,
  type ParticipantSetup,
} from "@geometrix/battle";
import {
  ARENAS,
  MAX_BATTLE_SECONDS,
  readArena,
  scenarios,
} from "../src/battle.ts";
import { scriptedCommands, verifySample } from "../src/battle-verify.ts";

const PARAMS = new URL(
  "../../../packages/battle/test/params.json",
  import.meta.url,
);

const BODIES: Record<Dna, { maxHp: number; capacity: number }> = {
  square: { maxHp: 300, capacity: 30 },
  triangle: { maxHp: 200, capacity: 20 },
  circle: { maxHp: 120, capacity: 10 },
};

/** The fixed test params with the countdown of the real battles. */
export function sampleParams(): BattleParams {
  const json = JSON.parse(readFileSync(PARAMS, "utf8")) as {
    start: { countdownMs: number };
  };
  json.start.countdownMs = 3000;
  return parseBattleParams(json);
}

/** The participant on the fixed HP and capacity, at the same fractions. */
function pin(member: ParticipantSetup): ParticipantSetup {
  const { maxHp, capacity } = BODIES[member.dna];
  const scale = (value: number, from: number, to: number) =>
    Math.floor((value * to) / from);
  return {
    ...member,
    hp: scale(member.hp, member.maxHp, maxHp),
    maxHp,
    carry: {
      materia: scale(member.carry.materia, member.capacity, capacity),
      cristal: scale(member.carry.cristal, member.capacity, capacity),
    },
    capacity,
  };
}

function pinCommand(command: unknown): unknown {
  const { type, participant } = command as {
    type: string;
    participant?: ParticipantSetup;
  };
  if (type !== "join") return command;
  return { ...(command as object), participant: pin(participant!) };
}

/** One line per battle: winner, ticks, then each participant's result. */
function play(
  name: string,
  setup: BattleSetup,
  params: BattleParams,
  script: unknown[][],
): string {
  const pinned = {
    ...setup,
    sides: setup.sides.map((side) => side.map(pin)),
  };
  const state = createBattle(pinned, params);
  const maxTicks = MAX_BATTLE_SECONDS * params.tick.ticksPerSecond;
  while (state.tick < maxTicks) {
    const commands = (script[state.tick] ?? []).map(pinCommand);
    for (const event of stepBattle(state, commands)) {
      if (event.type !== "ended") continue;
      const results = event.results.map(
        (r) => `${r.participant.id} ${r.outcome} ${r.hp} ${r.dealt}/${r.taken}`,
      );
      return `${name}: ${String(event.winnerSide)} ${state.tick} | ${results.join(", ")}`;
    }
  }
  return `${name}: unfinished`;
}

/** The sample's results under `params`. */
export function sampleResults(params: BattleParams): string[] {
  const maxTicks = MAX_BATTLE_SECONDS * params.tick.ticksPerSecond;
  const lines: string[] = [];
  for (const seed of [1, 42, 649]) {
    for (const s of verifySample(seed)) {
      const script = s.scripted ? scriptedCommands(seed + 1, maxTicks) : [];
      lines.push(play(`verify ${seed} ${s.name}`, s.setup, params, script));
    }
  }
  // The fixtures predate the duelist group: they keep the sample they had.
  for (const scenario of scenarios().filter((s) => s.group !== "duelist")) {
    for (const arena of ARENAS) {
      const setup: BattleSetup = {
        rule: "grid",
        arena: readArena(arena),
        seed: 7,
        sides: scenario.sides,
      };
      lines.push(play(`sweep ${scenario.id} ${arena}`, setup, params, []));
    }
  }
  return lines;
}
