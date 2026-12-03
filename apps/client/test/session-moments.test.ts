// The replay player's moments (M2 combat mode spec D33; plan section 7.7).

import type { BattleSummary, Moment } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import {
  jumpTick,
  momentText,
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
  it("writes each as plan 7.7 draws it", () => {
    const text = (m: Moment) => momentText(summary, m);
    expect(text(moment("kill", 1))).toBe("kill · Elias ■ derruba ●");
    expect(text(moment("kill", 1, 2))).toBe("kill · bot ● derruba ●");
    expect(text(moment("kill", 1, null))).toBe("kill · ● caiu");
    expect(text(moment("perfectParry", 1))).toBe("apara perfeita · Elias ■");
    expect(text(moment("guardBroken", 1))).toBe("guarda quebrada · Elias ■");
    expect(text(moment("duelistCombo", 1))).toBe("combo do duelista · Elias ■");
    expect(text(moment("multiKill", 1))).toBe("triple kill · Elias ■");
    expect(text(moment("backstabKill", 1))).toBe(
      "kill pelas costas · Elias ■ derruba ●",
    );
  });

  it("jumps the lead-in before one, never before the start", () => {
    expect(jumpTick({ tick: 200 }, 3000, 20)).toBe(140);
    expect(jumpTick({ tick: 30 }, 3000, 20)).toBe(0);
  });

  it("shares one mark among the moments of a tick", () => {
    const marks = timelineMarks(
      [
        moment("perfectParry", 100),
        moment("kill", 900),
        moment("kill", 900),
        moment("multiKill", 900),
      ],
      1000,
    );
    expect(marks).toEqual([
      { tick: 100, letters: "p", row: 0 },
      { tick: 900, letters: "kK", row: 0 },
    ]);
  });

  it("stacks marks too close to read", () => {
    const ticks = [100, 110, 120, 130, 160];
    const marks = timelineMarks(
      ticks.map((t) => moment("kill", t)),
      1000,
    );
    expect(marks.map((m) => m.row)).toEqual([0, 1, 2, 0, 0]);
  });

  it("titles the battle, by the arena's label while the room is there", () => {
    expect(replayTitle(7, summary, ARENAS, 20)).toBe(
      "Batalha #7 · 1 × 1 · arena duelo-1x1 · 1:42 · venceu o lado A",
    );
    expect(replayTitle(7, summary, [], 20)).toContain("arena duelo-1x1");
  });
});
