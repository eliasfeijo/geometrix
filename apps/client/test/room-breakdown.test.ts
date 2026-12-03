// Who did what to whom, and the result table's order (D49).

import { stepBattle, replayLog } from "@geometrix/battle";
import type { BattleSummary, ParticipantSummary } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import {
  dealtTo,
  EMPTY_TALLY,
  finalBlow,
  killsOf,
  ranked,
  takenFrom,
  tallied,
} from "../src/room/breakdown.ts";
import { replayTally } from "../src/room/session/replay.ts";
import { listing, playedBattle } from "./session-helpers.ts";

const base = listing(1, []).summary;

function who(id: number, kills: number, dealt: number): ParticipantSummary {
  return { ...base.participants[0]!, participant: id, kills, dealt };
}

describe("the result table's order", () => {
  it("is who survived longest, then kills, damage dealt and id", () => {
    const fall = (target: number, tick: number) => ({
      kind: "kill" as const,
      tick,
      participant: 1,
      target,
    });
    const summary: BattleSummary = {
      ...base,
      participants: [
        who(1, 0, 0),
        who(2, 3, 10),
        who(3, 0, 0),
        who(4, 1, 5),
        who(5, 1, 9),
        who(6, 0, 0),
      ],
      moments: [fall(1, 50), fall(2, 400), fall(3, 400)],
    };
    expect(ranked(summary).map((p) => p.participant)).toEqual([
      5, 4, 6, 2, 3, 1,
    ]);
  });
});

describe("a battle's tally", () => {
  it("agrees with the battle's own counts", async () => {
    const { log, end } = await playedBattle();
    const tally = replayTally(log);
    const ids = log.setup.sides.flat().map((_, i) => i + 1);
    const dealt = ids.flatMap((id) => dealtTo(tally, id));
    const taken = ids.flatMap((id) => takenFrom(tally, id));
    const total = tally.blows.reduce((sum, b) => sum + b.damage, 0);
    expect(total).toBeGreaterThan(0);
    expect(dealt.reduce((sum, s) => sum + s.damage, 0)).toBe(total);
    expect(taken.reduce((sum, s) => sum + s.damage, 0)).toBe(total);
    expect(tally.falls.length).toBe(ids.length - end.participants.length);
    for (const fall of tally.falls) {
      expect(finalBlow(tally, fall.victim)?.by).toBe(fall.by);
      expect(killsOf(tally, fall.by!)).toContain(fall);
    }
  });

  it("is the same added up frame by frame", async () => {
    const { log } = await playedBattle();
    const state = replayLog(log, { until: 0 });
    const commands = new Map(log.commands.map((c) => [c.tick, c.commands]));
    let tally = EMPTY_TALLY;
    while (state.ended === null) {
      tally = tallied(tally, stepBattle(state, commands.get(state.tick) ?? []));
    }
    expect(tally).toEqual(replayTally(log));
  });
});
