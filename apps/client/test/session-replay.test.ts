// The browser's replay of a stored battle (M2 combat mode spec S-2, S-3, S-4;
// plan sections 7 and 8, P16): the same hash the server stored, playing and
// seeking on the page's clock, the covers drawn lazily one at a time, and the
// time a preview takes to start on a 5 × 5.

import { battleView, replayLog } from "@geometrix/battle";
import type { RoomBattleRecord } from "@geometrix/protocol";
import { beforeAll, describe, expect, it } from "vitest";
import { Playback } from "../src/room/session/playback.ts";
import { SessionRecords } from "../src/room/session/records.ts";
import { BattleReplay } from "../src/room/session/replay.ts";
import { listing, playedBattle, type PlayedBattle } from "./session-helpers.ts";

let battle: PlayedBattle;

beforeAll(async () => {
  battle = await playedBattle();
}, 60_000);

const record = (n: number, coverTick: number): RoomBattleRecord => {
  const { startedAt, summary } = listing(n, []);
  return {
    n,
    startedAt,
    summary: { ...summary, coverTick },
    log: structuredClone(battle.log),
  };
};

describe("a stored battle in the browser", () => {
  it("reaches the stored final hash (S-4)", async () => {
    const replay = new BattleReplay(battle.log);
    replay.runTo(battle.log.ticks);
    expect(replay.done).toBe(true);
    expect(await replay.matches()).toBe(true);
    replay.restart();
    expect(replay.tick).toBe(0);
    expect(await replay.matches()).toBe(false);
  });

  it("plays at its speed and stops at the end", async () => {
    let now = 0;
    const playback = new Playback(battle.log, 8, () => now);
    playback.play();
    playback.frame(now);
    now = 100;
    // 100 ms at ×8 and 20 ticks a second.
    playback.frame(now);
    expect(playback.tick).toBe(16);
    expect(playback.screen.current.tick).toBe(16);
    expect(playback.screen.previous!.tick).toBe(15);
    while (!playback.ended) {
      now += 100;
      playback.frame(now);
    }
    expect(playback.playing).toBe(false);
    expect(playback.screen.current).toEqual(battleView(battle.end));
    expect(await playback.replay.matches()).toBe(true);
    // Playing again starts over.
    playback.play();
    expect(playback.tick).toBe(0);
  });

  it("seeks forth and back to the same views", () => {
    const playback = new Playback(battle.log, 1, () => 0);
    for (const tick of [120, 40, 90]) {
      playback.seek(tick);
      while (playback.target !== null) playback.frame(0);
      expect(playback.screen.current).toEqual(
        battleView(replayLog(battle.log, { until: tick })),
      );
    }
  });

  it("spreads a long seek over frames", () => {
    let now = 0;
    // Each look at the clock costs a millisecond.
    const playback = new Playback(battle.log, 1, () => now++);
    playback.seek(battle.log.ticks);
    expect(playback.target).toBe(battle.log.ticks);
    expect(playback.tick).toBe(battle.log.ticks);
    expect(playback.ended).toBe(false);
    while (playback.target !== null) playback.frame(now);
    expect(playback.ended).toBe(true);
  });

  it("draws covers one battle at a time, fetching each once", async () => {
    const asked: number[] = [];
    let slices = 0;
    const records = new SessionRecords(
      async (_code, n) => {
        asked.push(n);
        return record(n, 60);
      },
      async () => {
        slices++;
        let ticks = 25;
        return () => ticks-- > 0;
      },
    );
    const first = records.cover("ROOM", 1, null);
    const second = records.cover("ROOM", 2, null);
    expect(records.cover("ROOM", 1, null)).toBe(first);
    const cover = await first;
    expect(asked).toEqual([1]);
    expect(cover.view).toEqual(
      battleView(replayLog(battle.log, { until: 60 })),
    );
    expect(slices).toBe(3);
    await second;
    await records.record("ROOM", 1, null);
    expect(asked).toEqual([1, 2]);
  });

  it("asks again for a battle whose fetch failed", async () => {
    let fail = true;
    const records = new SessionRecords(
      async (_code, n) => {
        if (fail) throw new Error("down");
        return record(n, 10);
      },
      async () => () => true,
    );
    await expect(records.cover("ROOM", 1, null)).rejects.toThrow("down");
    fail = false;
    await expect(records.cover("ROOM", 1, null)).resolves.toBeDefined();
  });

  it("starts a 5 × 5's preview within 300 ms (spec section 8)", () => {
    const text = JSON.stringify(record(1, 60));
    const start = performance.now();
    // What the page does on a hover: parse the log, create, draw tick 0.
    const fetched = JSON.parse(text) as RoomBattleRecord;
    const playback = new Playback(fetched.log, 8);
    const view = playback.screen.current;
    const ms = performance.now() - start;
    expect(view.participants).toHaveLength(10);
    console.log(
      `preview of a 5 × 5 (${battle.log.ticks} ticks, ${text.length} bytes): first frame in ${ms.toFixed(1)} ms`,
    );
    expect(ms).toBeLessThan(300);
  });
});
