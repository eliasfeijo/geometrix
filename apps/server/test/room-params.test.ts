import { readFileSync } from "node:fs";
import { BattleParamsError, parseBattleParams } from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import { DEFAULT_CONFIG, loadConfig } from "../src/config.ts";
import {
  loadRoomParams,
  parseRoomParams,
  roomBattleParams,
  RoomParamsError,
  type RoomParams,
} from "../src/room/params.ts";
import { testBattleParams } from "./helpers.ts";

const FILE = new URL("../../../params/room.json", import.meta.url);

function json(): Record<string, Record<string, unknown>> {
  return JSON.parse(readFileSync(FILE, "utf8"));
}

function issuesOf(edit: (p: ReturnType<typeof json>) => void): string[] {
  const input = json();
  edit(input);
  try {
    parseRoomParams(input);
  } catch (error) {
    if (error instanceof RoomParamsError) return error.issues;
    throw error;
  }
  return [];
}

describe("params/room.json", () => {
  test("has the spec section 6 values", () => {
    expect(loadRoomParams(FILE)).toEqual({
      battle: { inactivity: { timeoutMs: 30_000 } },
      pause: { countdownMs: 3000 },
      times: {
        adminHandoverMs: 60_000,
        emptyRoomMs: 600_000,
        resultMs: 45000,
        pingMs: 2000,
        pingTimeoutMs: 6000,
      },
      badges: {
        multiKill: 3,
        loneWinnerHpPermille: 250,
        flawlessMinPerSide: 2,
        oneAgainstManyKills: 2,
        oneAgainstManyMinPerSide: 2,
        scores: {
          multiKill: 500,
          oneAgainstMany: 400,
          extraKill: 250,
          loneWinner: 350,
          duelistCombo: 300,
          flawless: 200,
        },
      },
      session: { momentLeadInMs: 3000, previewSpeed: 8 },
      // P spec section 11 (D15, D20, D23), provisional.
      open: {
        startDelayMs: 15_000,
        maxPlayers: 40,
        joinsPerMinute: 6,
        questionnaireAfter: 3,
      },
    });
  });

  test("refuses unknown keys, missing keys and non-integers", () => {
    expect(
      issuesOf((p) => {
        p.times!.resultMs = 1.5;
        p.times!.extra = 1;
        delete p.badges!.multiKill;
        p.extra = {};
      }),
    ).toEqual([
      "times.resultMs: expected an integer",
      "times.extra: unknown",
      "badges.multiKill: missing",
      "extra: unknown",
    ]);
  });

  test("refuses values out of range and a missing battle override", () => {
    expect(
      issuesOf((p) => {
        p.badges!.loneWinnerHpPermille = 1001;
        p.times!.pingMs = 0;
        delete p.battle;
      }),
    ).toEqual([
      "battle: missing",
      "times.pingMs: must be >= 1",
      "badges.loneWinnerHpPermille: must be <= 1000",
    ]);
    expect(() => parseRoomParams([])).toThrow(RoomParamsError);
  });

  test("GEO_ROOM_PARAMS picks the file", () => {
    expect(loadConfig({}).roomParamsFile).toBe(DEFAULT_CONFIG.roomParamsFile);
    expect(loadConfig({ GEO_ROOM_PARAMS: "x.json" }).roomParamsFile).toBe(
      "x.json",
    );
  });
});

describe("roomBattleParams", () => {
  const room = loadRoomParams(FILE);
  const withBattle = (battle: Record<string, unknown>): RoomParams => ({
    ...room,
    battle,
  });

  test("overrides the inactivity clock and nothing else", () => {
    const base = testBattleParams();
    const before = structuredClone(base);
    const params = roomBattleParams(base, room);
    expect(params).toEqual({ ...before, inactivity: { timeoutMs: 30_000 } });
    expect(base).toEqual(before);
    // The server's own params take it too.
    const server = parseBattleParams(
      JSON.parse(
        readFileSync(
          new URL("../../../params/battle.json", import.meta.url),
          "utf8",
        ),
      ),
    );
    expect(roomBattleParams(server, room).inactivity.timeoutMs).toBe(30_000);
  });

  test("a nested value merges next to its siblings", () => {
    const base = testBattleParams();
    const params = roomBattleParams(
      base,
      withBattle({ kits: { dodge: { cells: 3 } } }),
    );
    expect(params.kits.dodge).toEqual({ ...base.kits.dodge, cells: 3 });
    expect(params.kits.strike).toEqual(base.kits.strike);
  });

  test("the merged params are validated whole", () => {
    const base = testBattleParams();
    for (const battle of [
      { inactivity: { timeoutMs: 30_001 } },
      { inactivity: { timeout: 1 } },
      { inactivity: 5 },
      { nothing: 1 },
    ]) {
      expect(() => roomBattleParams(base, withBattle(battle))).toThrow(
        BattleParamsError,
      );
    }
  });
});
