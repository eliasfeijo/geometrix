// npm run soak:room's parts (M2 combat mode plan section 8, P18): its forms
// pass the room's own checks, its readings add up, and its headless client
// plays a battle on a real server whose session replays.

import { arenaCatalog } from "../src/room/arenas.ts";
import {
  createRoom,
  join,
  connect,
  seatOf,
  setForm,
  setMode,
  startIssue,
  isRefusal,
  type RoomModel,
} from "../src/room/model.ts";
import type { RoomSessionFile } from "@geometrix/protocol";
import { afterEach, describe, expect, test } from "vitest";
import {
  bandwidth,
  checkSession,
  formatOf,
  humanCount,
  Lateness,
  parseSoakRoomArgs,
  passed,
  PLAYERS,
  random,
  randomInput,
  report,
  SOAK_FORMATS,
  soakForm,
  SoakRoomError,
  verdicts,
  type SocketBattle,
  type SoakRoomResult,
} from "../src/soak-room.ts";
import { SoakRoomClient } from "../src/soak-room-client.ts";
import { testApp, testBattleParams, testRoomParams } from "./helpers.ts";

describe("parseSoakRoomArgs", () => {
  test("defaults: a short run of 2 rooms, away from the usual ports", () => {
    expect(parseSoakRoomArgs([])).toEqual({
      rooms: 2,
      battles: 4,
      seed: 42,
      port: 8087,
      db: undefined,
      out: "runs",
    });
  });

  test.each([["--rooms", "0"], ["--battles", "x"], ["--nothing"]])(
    "refuses %s %s",
    (...args) => {
      expect(() => parseSoakRoomArgs(args)).toThrow(SoakRoomError);
    },
  );
});

describe("the soak's battles", () => {
  const catalog = arenaCatalog();

  /** A room with the soak's eight players, all connected and in "play". */
  function eight(): RoomModel {
    let model = createRoom(
      "CODE",
      { name: "p1", tokenHash: "h1" },
      testBattleParams(),
    );
    for (let i = 2; i <= PLAYERS; i++) {
      const joined = join(model, `p${i}`, `h${i}`);
      if (isRefusal(joined)) throw new Error(joined);
      model = joined.model;
    }
    for (let i = 1; i <= PLAYERS; i++) {
      for (const change of [
        (m: RoomModel) => connect(m, i, 0, 1000),
        (m: RoomModel) => setMode(m, i, "play"),
      ]) {
        const next = change(model);
        if (isRefusal(next)) throw new Error(next);
        model = next;
      }
    }
    return model;
  }

  test("every format's form can start, its humans spread over the sides", () => {
    let model = eight();
    // The formats in turn on one room, as the soak plays them.
    for (const format of [...SOAK_FORMATS, ...SOAK_FORMATS]) {
      const next = setForm(model, 1, soakForm(format), catalog);
      if (isRefusal(next)) throw new Error(`${format.label}: ${next}`);
      model = next;
      expect(startIssue(model, false, catalog)).toBeNull();
      const seated = model.players.filter((p) => seatOf(model, p.id));
      expect(seated).toHaveLength(humanCount(format.sizes));
      const humans = model.form.sides.map(
        (places) => places.filter((p) => p.kind === "human").length,
      );
      expect(Math.max(...humans) - Math.min(...humans)).toBeLessThanOrEqual(1);
    }
  });

  test("each of two rooms plays two 5x5s in the default run", () => {
    // Room i starts three formats on from the one before (soak-room-main.ts).
    for (const room of [0, 1]) {
      const labels = Array.from(
        { length: parseSoakRoomArgs([]).battles },
        (_, n) => formatOf(room, n + 1).label,
      );
      expect(labels.filter((l) => l === "5x5")).toHaveLength(2);
    }
  });

  test("mixes humans and bots wherever there is room for both", () => {
    expect(SOAK_FORMATS.map((f) => [f.label, humanCount(f.sizes)])).toEqual(
      expect.arrayContaining([
        ["5x5", 8],
        ["3x3", 4],
        ["3x3x3", 8],
        ["5x5x5", 8],
        ["1x1", 1],
        ["1x1x1", 1],
      ]),
    );
  });

  test("the same seed presses the same keys", () => {
    const keys = (seed: number) => {
      const next = random(seed);
      return Array.from({ length: 50 }, () => randomInput(next, 3));
    };
    expect(keys(7)).toEqual(keys(7));
    expect(keys(7)).not.toEqual(keys(8));
    expect(new Set(keys(7).map((k) => k.type))).toEqual(
      new Set(["intent", "dodge", "attackOnce"]),
    );
  });
});

describe("the readings", () => {
  test("a tick is late when it ran as the next one was due", () => {
    const lateness = new Lateness();
    lateness.tick(1, 51, 50);
    lateness.tick(2, 149, 50);
    lateness.tick(3, 200, 50);
    expect(lateness.reading()).toEqual({
      ticks: 3,
      lateness: { median: 49, p99: 50, max: 50 },
      late: 1,
    });
  });

  const reading = (format: string, frameBytes: number): SocketBattle => ({
    room: 0,
    battle: 1,
    format,
    socket: 0,
    seconds: 10,
    frames: 200,
    frameBytes,
    stateBytes: 1000,
    peakFrameBytes: frameBytes / 5,
    wireBytes: frameBytes / 10,
  });

  const result = (over: Partial<SoakRoomResult> = {}): SoakRoomResult => ({
    id: "soak-room-test",
    options: parseSoakRoomArgs(["--rooms", "1", "--battles", "1"]),
    minutes: 1,
    server: {
      battles: 1,
      ticks: 200,
      late: 0,
      lateness: { median: 1, p99: 2, max: 3 },
      cpuMs: 100,
      wallMs: 10_000,
      loopDelayMaxMs: 5,
      maxRssMb: 100,
    },
    readings: [reading("5x5", 100_000)],
    battles: [{ room: 0, n: 1, format: "5x5", seconds: 10, winner: 0 }],
    sessions: [{ battles: 1, mismatches: [] }],
    dbMb: 1,
    compressed: { sockets: 12, of: 12 },
    drops: 0,
    rejects: {},
    errors: [],
    ...over,
  });

  test("bytes per socket per second, by format", () => {
    expect(
      bandwidth([reading("5x5", 100_000), reading("5x5", 300_000)]),
    ).toEqual([
      {
        format: "5x5",
        readings: 2,
        frames: { median: 30_000, mean: 20_000, max: 30_000 },
        states: { median: 100, mean: 100, max: 100 },
        peak: 60_000,
        wire: { median: 3000, mean: 2000, max: 3000 },
      },
    ]);
  });

  test("a sound run passes, its bandwidth told apart", () => {
    expect(passed(result())).toBe(true);
    expect(report(result())).toContain("bandwidth within budget");
    // The budget is what travels, compressed (D38).
    const over = result({ readings: [reading("5x5", 2_000_000)] });
    expect(passed(over)).toBe(true);
    expect(report(over)).toContain("bandwidth OVER");
  });

  test.each<[string, Partial<SoakRoomResult>]>([
    ["a late tick", { server: { ...result().server, late: 1 } }],
    ["a dropped socket", { drops: 1 }],
    ["a battle missing", { battles: [] }],
    ["an error", { errors: ["room 0: timed out"] }],
    ["a replay that differs", { sessions: [{ battles: 1, mismatches: [1] }] }],
  ])("%s fails it", (_, over) => {
    expect(passed(result(over))).toBe(false);
  });

  test("no 5x5, no bandwidth verdict", () => {
    expect(verdicts(result({ readings: [] })).bandwidth).toBeNull();
  });
});

describe("the soak's client", () => {
  let close: (() => Promise<void>) | null = null;
  afterEach(async () => {
    await close?.();
    close = null;
  });

  test("plays a battle on a server, whose session replays", async () => {
    const roomParams = testRoomParams();
    // The clock moves in synchronous loops, where no pong can come back.
    roomParams.times.pingTimeoutMs = 1_000_000_000;
    const t = await testApp({}, undefined, undefined, roomParams);
    close = t.app.close;
    const { body } = await t.post("/api/rooms", { name: "p1" });
    const { code, token } = body as { code: string; token: string };
    const client = new SoakRoomClient({
      base: t.base.replace("http", "ws"),
      code,
      token,
    });
    await client.until(() => client.room !== null, "the welcome");
    const duel = SOAK_FORMATS.find((f) => f.label === "1x1")!;
    expect(await client.command({ type: "setMode", mode: "play" })).toBeNull();
    expect(
      await client.command({ type: "setForm", form: soakForm(duel) }),
    ).toBeNull();
    expect(await client.command({ type: "start" })).toBeNull();
    expect(await client.command({ type: "start" })).toBe("battleRunning");
    await client.until(() => client.battle === 1, "the battle's opening");
    expect(client.participant).not.toBeNull();
    const next = random(1);
    const host = t.app.rooms.find(code)!;
    // A key every second, until the end (the bot wins or the clock runs out).
    for (let s = 0; s < 600 && host.phase === "running"; s++) {
      client.input(1, randomInput(next, client.participant!));
      await client.command({ type: "pickDna", dna: "square" });
      t.timers.advance(1000);
    }
    await client.until(() => client.results.length === 1, "the result");
    const [tally] = client.tallies;
    expect(tally!.frames).toBe(client.results[0]!.summary.ticks);
    expect(tally!.frameBytes).toBeGreaterThan(0);
    // The room's socket is compressed (D38): less travels than the JSON.
    expect(client.extensions).toContain("permessage-deflate");
    expect(tally!.wireBytes).toBeGreaterThan(0);
    expect(tally!.wireBytes).toBeLessThan(tally!.frameBytes / 2);
    const session = await t.get(`/api/rooms/${code}/session?token=${token}`);
    const file = (await session.res.json()) as RoomSessionFile;
    expect(checkSession(file)).toEqual({ battles: 1, mismatches: [] });
    expect(client.dropped).toBeNull();
    client.close();
  });
});
