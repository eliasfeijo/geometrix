// "Kits off is today" (M2 kits spec H-2, plan P6): the results of a fixed
// sample of battles, recorded before any kit rule existed. The state's hash
// changes with the kits (it has new fields); the results must not. The sample
// is the `battle verify` one plus a slice of the sweep, on the fixed test
// params and the fixed HP and capacity below, so balancing does not move it.
// Recorded with `GEO_RECORD=1 npx vitest run apps/cli/test/kits-off.test.ts`;
// record again only when a rule outside the kits changes on purpose.

import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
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

const FIXTURE = new URL("./fixtures/kits-off.json", import.meta.url);
const PARAMS = new URL(
  "../../../packages/battle/test/params.json",
  import.meta.url,
);

const BODIES: Record<Dna, { maxHp: number; capacity: number }> = {
  square: { maxHp: 300, capacity: 30 },
  triangle: { maxHp: 200, capacity: 20 },
  circle: { maxHp: 120, capacity: 10 },
};

function offParams(): BattleParams {
  const json = JSON.parse(readFileSync(PARAMS, "utf8")) as {
    start: { countdownMs: number };
  };
  json.start.countdownMs = 3000;
  const params = parseBattleParams(json);
  const { kits } = params;
  return {
    ...params,
    kits: {
      ...kits,
      dodge: { ...kits.dodge, enabled: 0 },
      strike: { ...kits.strike, enabled: 0 },
      guard: { ...kits.guard, enabled: 0 },
      lance: { ...kits.lance, enabled: 0 },
      fan: { ...kits.fan, enabled: 0 },
    },
  };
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

function results(): string[] {
  const params = offParams();
  const maxTicks = MAX_BATTLE_SECONDS * params.tick.ticksPerSecond;
  const lines: string[] = [];
  for (const seed of [1, 42, 649]) {
    for (const s of verifySample(seed)) {
      const script = s.scripted ? scriptedCommands(seed + 1, maxTicks) : [];
      lines.push(play(`verify ${seed} ${s.name}`, s.setup, params, script));
    }
  }
  for (const scenario of scenarios()) {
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

describe("kits off is today (spec H-2)", () => {
  test(
    "the sample's results are the recorded ones",
    { timeout: 60_000 },
    () => {
      const now = results();
      if (process.env.GEO_RECORD === "1") {
        writeFileSync(FIXTURE, `${JSON.stringify(now, null, 2)}\n`);
      }
      expect(now).toEqual(JSON.parse(readFileSync(FIXTURE, "utf8")));
    },
  );
});
