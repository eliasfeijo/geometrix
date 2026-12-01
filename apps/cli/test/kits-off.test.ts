// "Kits off is today" (M2 kits spec H-2, plan P6): the results of a fixed
// sample of battles (sample-results.ts), recorded before any kit rule
// existed. The state's hash changes with the kits (it has new fields); the
// results must not.
// Recorded with `GEO_RECORD=1 npx vitest run apps/cli/test/kits-off.test.ts`;
// record again only when a rule outside the kits changes on purpose.

import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { BattleParams } from "@geometrix/battle";
import { sampleParams, sampleResults } from "./sample-results.ts";

const FIXTURE = new URL("./fixtures/kits-off.json", import.meta.url);

function offParams(): BattleParams {
  const params = sampleParams();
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

describe("kits off is today (spec H-2)", () => {
  test(
    "the sample's results are the recorded ones",
    { timeout: 60_000 },
    () => {
      const now = sampleResults(offParams());
      if (process.env.GEO_RECORD === "1") {
        writeFileSync(FIXTURE, `${JSON.stringify(now, null, 2)}\n`);
      }
      expect(now).toEqual(JSON.parse(readFileSync(FIXTURE, "utf8")));
    },
  );
});
