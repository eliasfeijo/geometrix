import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseBattleParams } from "@geometrix/battle";
import { afterAll, describe, expect, test } from "vitest";
import { run, type Output } from "../src/main.ts";
import {
  compositions,
  formatName,
  ROOM_FORMATS,
  roomStats,
  roomSweep,
} from "../src/room-sweep.ts";
import type { BattleRecord } from "../src/battle.ts";

const PARAMS_FILE = "packages/battle/test/params.json";
const params = parseBattleParams(
  JSON.parse(
    readFileSync(
      new URL("../../../packages/battle/test/params.json", import.meta.url),
      "utf8",
    ),
  ),
);

const scratch = mkdtempSync(join(tmpdir(), "geo-room-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function capture() {
  const lines: string[] = [];
  const errors: string[] = [];
  const out: Output = {
    log: (line) => lines.push(line),
    error: (line) => errors.push(line),
    clock: () => performance.now(),
  };
  return { out, lines, errors };
}

describe("the formats", () => {
  test("the six presets' formats and the four-side one", () => {
    expect(ROOM_FORMATS.map((f) => `${f.arena} ${formatName(f)}`)).toEqual([
      "duelo-1x1 1x1",
      "3x3 3x3",
      "5x5 5x5",
      "tres-1x1x1 1x1x1",
      "tres-3x3x3 3x3x3",
      "tres-5x5x5 5x5x5",
      "tres-5x5x5 5x5x5x5",
    ]);
  });

  test("teams are the same on every side", () => {
    const [only, ...rest] = compositions(ROOM_FORMATS[2]!);
    expect(rest).toEqual([]);
    const team = ["square", "triangle", "circle", "square", "triangle"];
    expect(only).toEqual([team, team]);
  });

  test("one creep a side: every DNA on every side as often", () => {
    const all = compositions(ROOM_FORMATS[3]!);
    expect(all).toHaveLength(27);
    for (let side = 0; side < 3; side++) {
      expect(all.filter((c) => c[side]![0] === "circle")).toHaveLength(9);
    }
  });
});

describe("roomStats", () => {
  const record = (
    winnerSide: number | null,
    ticks: number,
    idle = false,
  ): BattleRecord => ({
    scenario: "x",
    arena: "x",
    seed: 1,
    winnerSide,
    ticks,
    ms: ticks / 100,
    idle,
    edge: false,
    cut: false,
    firstEscaped: false,
    creeps: [],
  });

  test("a battle with no winner is a draw", () => {
    const stats = roomStats(
      [record(0, 400), record(1, 200), record(null, 600, true), record(1, 800)],
      2,
      params,
    );
    expect(stats).toMatchObject({
      battles: 4,
      wins: [1, 2],
      draws: 1,
      idleDraws: 1,
      cut: 0,
      seconds: [10, 20, 40, 40],
      msPer2400: 24,
    });
  });
});

describe("roomSweep", () => {
  test("every battle ends, and the same seeds give the same battles", () => {
    const options = { id: "t", params, paramsSource: "test", seeds: [1, 2] };
    const outcome = (r: BattleRecord) => [
      r.scenario,
      r.seed,
      r.winnerSide,
      r.ticks,
    ];
    const first = roomSweep(options);
    expect(first.cells.map((c) => c.records.length)).toEqual([
      18, 2, 2, 54, 2, 2, 2,
    ]);
    const records = first.cells.flatMap((c) => c.records);
    expect(records.filter((r) => r.cut || r.edge)).toEqual([]);
    expect(
      roomSweep(options)
        .cells.flatMap((c) => c.records)
        .map(outcome),
    ).toEqual(records.map(outcome));
  }, 60_000);

  test("geo battle sweep --room writes the report", async () => {
    const { out, lines, errors } = capture();
    const code = await run(
      [
        "battle",
        "sweep",
        "--room",
        "--seeds",
        "1",
        "--params",
        PARAMS_FILE,
        "--out",
        scratch,
        "--id",
        "room",
      ],
      out,
    );
    expect(errors).toEqual([]);
    expect(code).toBe(0);
    expect(lines.join("\n")).toContain("41 battles");
    const report = readFileSync(join(scratch, "room", "battle.md"), "utf8");
    expect(report).toContain("inatividade 30 s");
    expect(report).toContain("3x3x3 em `tres-3x3x3` (41 × 41)");
    expect(report).toContain("## 1x1x1, por distribuição de DNAs");
  }, 60_000);

  test("--room takes no --kits, and --room-params needs it", async () => {
    for (const args of [
      ["--room", "--kits", "off"],
      ["--room-params", "params/room.json"],
    ]) {
      const { out, errors } = capture();
      expect(await run(["battle", "sweep", ...args], out)).not.toBe(0);
      expect(errors.join("\n")).toContain("--room");
    }
  });
});
