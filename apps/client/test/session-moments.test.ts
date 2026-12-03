// The replay player's moments (M2 combat mode spec D33; plan section 7.7).

import type { BattleSummary, Moment } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import {
  currentMoments,
  jumpTick,
  momentParts,
  replayTitle,
  timelineMarks,
} from "../src/room/session/moments.ts";
import { ARENAS } from "./room-helpers.ts";
import { listing } from "./session-helpers.ts";

const summary: BattleSummary = listing(7, [
  { kind: "multiKill", participant: 1, tick: 90, count: 3 },
]).summary;

const moment = (
  kind: Moment["kind"],
  tick: number,
  participant: number | null = 1,
): Moment => ({ kind, tick, participant, target: 2 });

describe("a replay's moments", () => {
  const line = (m: Moment) =>
    momentParts(summary, m)
      .map((p) => p.text)
      .join("");

  it("writes each as plan 7.7 draws it", () => {
    expect(line(moment("kill", 1))).toBe("kill · Elias ■ derruba Taro ● bot");
    expect(line(moment("kill", 1, 2))).toBe(
      "kill · Taro ● bot derruba Taro ● bot",
    );
    expect(line(moment("kill", 1, null))).toBe("kill · Taro ● bot caiu");
    expect(line(moment("perfectParry", 1))).toBe("apara perfeita · Elias ■");
    expect(line(moment("guardBroken", 1))).toBe("guarda quebrada · Elias ■");
    expect(line(moment("duelistCombo", 1))).toBe("combo do duelista · Elias ■");
    expect(line(moment("multiKill", 1))).toBe("triple kill · Elias ■");
    expect(line(moment("backstabKill", 1))).toBe(
      "kill pelas costas · Elias ■ derruba Taro ● bot",
    );
  });

  it("colors each creep named by its side", () => {
    expect(momentParts(summary, moment("kill", 1)).map((p) => p.side)).toEqual([
      null,
      0,
      null,
      1,
    ]);
  });

  it("stands on the last moments reached, those of a tick together", () => {
    const moments = [10, 40, 40, 90].map((t) => moment("kill", t));
    expect(currentMoments(moments, 0)).toBeNull();
    expect(currentMoments(moments, 9)).toBeNull();
    expect(currentMoments(moments, 10)).toEqual([0, 0]);
    expect(currentMoments(moments, 89)).toEqual([1, 2]);
    expect(currentMoments(moments, 500)).toEqual([3, 3]);
    expect(currentMoments([], 5)).toBeNull();
  });

  it("jumps the lead-in before one, never before the start", () => {
    expect(jumpTick({ tick: 200 }, 3000, 20)).toBe(140);
    expect(jumpTick({ tick: 30 }, 3000, 20)).toBe(0);
  });

  const marksOf = (moments: Moment[]) =>
    timelineMarks({ ...summary, moments }, 1000);

  it("shares one mark among the moments of a tick, each side's letter", () => {
    const marks = marksOf([
      moment("perfectParry", 100),
      moment("kill", 900),
      moment("kill", 900, 2),
      moment("multiKill", 900),
    ]);
    expect(marks.map((m) => [m.tick, m.row, m.moments.length])).toEqual([
      [100, 0, 1],
      [900, 0, 3],
    ]);
    expect(marks[1]!.letters).toEqual([
      { letter: "k", side: 0 },
      { letter: "k", side: 1 },
      { letter: "K", side: 0 },
    ]);
  });

  it("stacks marks too close to read", () => {
    const ticks = [100, 110, 120, 130, 160];
    const marks = marksOf(ticks.map((t) => moment("kill", t)));
    expect(marks.map((m) => m.row)).toEqual([0, 1, 2, 0, 0]);
  });

  it("titles the battle, by the arena's label while the room is there", () => {
    expect(replayTitle(7, summary, ARENAS, 20)).toBe(
      "Batalha #7 · 1 × 1 · arena duelo-1x1 · 1:42 · venceu o lado A",
    );
    expect(replayTitle(7, summary, [], 20)).toContain("arena duelo-1x1");
  });
});
