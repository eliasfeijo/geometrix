// "K+ off is today" (arcane duelist plan section 8): the fixed sample of
// battles (sample-results.ts) with K's kits switched as params/battle.json
// had them when K+ started (dodge, strike, guard and fan on, the lance off),
// recorded before any K+ rule existed. Every K+ switch off, every `windupMs`
// 0 and the triangle's shot must keep these results.
// Recorded with `GEO_RECORD=1 npx vitest run apps/cli/test/kplus-off.test.ts`;
// record again only when a rule outside K+ changes on purpose.

import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { BattleParams } from "@geometrix/battle";
import { sampleParams, sampleResults } from "./sample-results.ts";

const FIXTURE = new URL("./fixtures/kplus-off.json", import.meta.url);

function todayParams(): BattleParams {
  const params = sampleParams();
  const { kits } = params;
  return {
    ...params,
    kits: {
      ...kits,
      dodge: { ...kits.dodge, enabled: 1 },
      strike: { ...kits.strike, enabled: 1 },
      guard: { ...kits.guard, enabled: 1 },
      lance: { ...kits.lance, enabled: 0 },
      fan: { ...kits.fan, enabled: 1 },
    },
  };
}

describe("K+ off is today (arcane duelist plan section 8)", () => {
  test(
    "the sample's results are the recorded ones",
    { timeout: 60_000 },
    () => {
      const now = sampleResults(todayParams());
      if (process.env.GEO_RECORD === "1") {
        writeFileSync(FIXTURE, `${JSON.stringify(now, null, 2)}\n`);
      }
      expect(now).toEqual(JSON.parse(readFileSync(FIXTURE, "utf8")));
    },
  );
});
