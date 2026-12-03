// A room on the server, socket-free on a fake clock (M2 combat mode spec
// V-1..V-8, B-1..B-6, T-1..T-3, D13, D22-D24; plan sections 4 and 8, "room
// flows"): the start and its refusals, the end with the score, the record and
// the result time, the stop, a disconnect mid-battle, the admin's handover,
// training, the rooms by code and the empty-room close.

import { botName } from "@geometrix/protocol";
import { replayLog, countdownTicks } from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import { battleHash } from "../src/hash.ts";
import { arenaCatalog } from "../src/room/arenas.ts";
import { roomKits, seatOf } from "../src/room/model.ts";
import { loadRoomParams } from "../src/room/params.ts";
import type { RoomBattle } from "../src/room/battle.ts";
import type { FinishedBattle, RoomHost } from "../src/room/room.ts";
import { CODE_ALPHABET, roomCode, Rooms } from "../src/room/rooms.ts";
import { FakeTimers, testBattleParams, testParams } from "./helpers.ts";

const roomParams = loadRoomParams(
  new URL("../../../params/room.json", import.meta.url),
);
const { adminHandoverMs, emptyRoomMs, resultMs } = roomParams.times;
const params = testBattleParams();
const TICK = 1000 / params.tick.ticksPerSecond;

/** Bytes that count up, so each room gets a new code. */
function counter(): (n: number) => Uint8Array {
  let next = 0;
  return (n) =>
    Uint8Array.from({ length: n }, (_, i) => (i === n - 1 ? next++ : 0));
}

function rooms(timers = new FakeTimers(), battleParams = params) {
  let seed = 100;
  const list = new Rooms({
    roomParams,
    catalog: arenaCatalog(),
    kits: roomKits(testParams()),
    timers,
    maxCatchUp: 40,
    seed: () => seed++,
    isoNow: () => "2026-12-03T00:00:00.000Z",
    battleParams,
    randomBytes: counter(),
  });
  return { list, timers };
}

type Room = {
  host: RoomHost;
  timers: FakeTimers;
  opened: { battle: RoomBattle; trainee: number | null }[];
  finished: FinishedBattle[];
};

/** A room with the admin (1) and players 2 and 3, all connected. */
function room(battleParams = params): Room {
  const { list, timers } = rooms(new FakeTimers(), battleParams);
  const host = list.create("Admin", "h1");
  if (typeof host === "string") throw new Error(host);
  expect(host.join("Bia", "h2")).toBe(2);
  expect(host.join("Caio", "h3")).toBe(3);
  for (const id of [1, 2, 3]) expect(host.connect(id)).toBeNull();
  const opened: Room["opened"] = [];
  const finished: FinishedBattle[] = [];
  host.onBattleOpen((battle, trainee) => opened.push({ battle, trainee }));
  host.onFinished((battle) => finished.push(battle));
  return { host, timers, opened, finished };
}

/** Player 2 (a square) against a hard square bot in the duel. */
function humanAgainstBot(host: RoomHost): void {
  expect(
    host.command(1, {
      type: "setForm",
      form: {
        arena: "duelo-1x1",
        sides: [
          [{ kind: "human", dna: "square", locked: false }],
          [
            {
              kind: "bot",
              dna: "square",
              preset: "frontline",
              reaction: "hard",
            },
          ],
        ],
      },
    }),
  ).toBeNull();
  expect(host.command(2, { type: "setMode", mode: "play" })).toBeNull();
}

function runToEnd(battle: RoomBattle, timers: FakeTimers): void {
  for (let i = 0; i < 100_000 && battle.status === "running"; i++)
    timers.advance(TICK);
  expect(battle.state.ended).not.toBeNull();
}

/** Resumes a player's paused training, past any countdown (D42, D46). */
function resume(host: RoomHost, timers: FakeTimers, player: number): void {
  const battle = host.trainingOf(player)!;
  expect(host.battlePause(player, battle.id)).toBeNull();
  timers.advance(roomParams.pause.countdownMs);
  expect(battle.pause.state).toBeNull();
}

describe("a room battle (B-1, B-4, B-5, V-7, D23)", () => {
  test("start, end with the score and the record, the result time, then waiting", () => {
    const { host, timers, opened, finished } = room();
    humanAgainstBot(host);
    expect(host.command(2, { type: "start" })).toBe("notAdmin");
    expect(host.command(1, { type: "start" })).toBeNull();
    expect(host.phase).toBe("running");
    expect(opened).toHaveLength(1);
    const { battle, trainee } = opened[0]!;
    expect(trainee).toBeNull();
    expect(battle.id).toBe(1);
    expect(battle.log.setup.seed).toBe(100);
    expect(host.view()).toMatchObject({ phase: "running", battle: 1 });
    expect(host.command(1, { type: "start" })).toBe("battleRunning");
    runToEnd(battle, timers);
    expect(host.phase).toBe("result");
    expect(finished).toHaveLength(1);
    const record = finished[0]!;
    expect(record.n).toBe(1);
    expect(record.startedAt).toBe("2026-12-03T00:00:00.000Z");
    expect(record.log.finalHash).toBe(battleHash(replayLog(record.log)));
    // The idle human loses to the bot: a battle and a death, no win.
    expect(record.summary.winnerSide).toBe(1);
    expect(host.model.score).toEqual([
      { player: 2, battles: 1, wins: 0, kills: 0, deaths: 1 },
    ]);
    expect(host.model.battles).toBe(1);
    expect(host.view().battles).toBe(1);
    timers.advance(resultMs - 1);
    expect(host.phase).toBe("result");
    timers.advance(1);
    expect(host.phase).toBe("waiting");
    expect(host.battle).toBeNull();
    // The player keeps the place for the next battle (D14).
    expect(seatOf(host.model, 2)).toMatchObject({ side: 0, place: 0 });
    expect(host.command(1, { type: "start" })).toBeNull();
    expect(opened[1]!.battle.id).toBe(2);
  });

  test("the next battle may start while the last one's result shows (D50)", () => {
    const { host, timers, opened } = room();
    humanAgainstBot(host);
    host.command(1, { type: "start" });
    runToEnd(opened[0]!.battle, timers);
    expect(host.view()).toMatchObject({ phase: "result", startIssue: null });
    expect(host.command(1, { type: "start" })).toBeNull();
    expect(opened[1]!.battle.id).toBe(2);
    expect(host.battle).toBe(opened[1]!.battle);
    // The last result's time, running out, leaves the new battle alone.
    timers.advance(resultMs);
    expect(host.phase).not.toBe("waiting");
    expect(host.battle).toBe(opened[1]!.battle);
  });

  test("a stop counts nothing and the next battle takes the same number", () => {
    const { host, timers, opened, finished } = room();
    humanAgainstBot(host);
    expect(host.command(1, { type: "stop" })).toBe("noBattle");
    host.command(1, { type: "start" });
    timers.advance(10 * TICK);
    expect(host.command(2, { type: "stop" })).toBe("notAdmin");
    expect(host.command(1, { type: "stop" })).toBeNull();
    expect(host.phase).toBe("waiting");
    expect(opened[0]!.battle.status).toBe("ended");
    timers.advance(100 * TICK);
    expect(opened[0]!.battle.state.tick).toBe(10);
    expect(finished).toEqual([]);
    expect(host.model.score).toEqual([]);
    expect(host.model.battles).toBe(0);
    expect(host.view().battles).toBe(0);
    host.command(1, { type: "start" });
    expect(opened[1]!.battle.id).toBe(1);
  });

  test("a start is refused with a human place empty or an arena that does not fit", () => {
    const { host } = room();
    expect(host.command(1, { type: "start" })).toBe("humanPlaceEmpty");
    host.command(1, {
      type: "setForm",
      form: {
        arena: "duelo-1x1",
        sides: [0, 1, 2].map(() => [
          { kind: "bot", dna: "circle", preset: "marksman", reaction: "easy" },
        ]),
      },
    });
    expect(host.command(1, { type: "start" })).toBe("arenaDoesNotFit");
  });

  test("a disconnect mid-battle hands the creep to its gambits, a reconnect back (D22)", () => {
    const { host, timers, opened } = room();
    humanAgainstBot(host);
    host.command(1, { type: "start" });
    const { battle } = opened[0]!;
    timers.advance(TICK);
    expect(battle.state.participants[0]!.controller).toBe("human");
    host.disconnect(2);
    timers.advance(TICK);
    expect(battle.state.participants[0]!.controller).toBe("gambits");
    expect(host.view().players[1]).toMatchObject({ id: 2, connected: false });
    host.connect(2);
    timers.advance(TICK);
    expect(battle.state.participants[0]!.controller).toBe("human");
    // Inputs and P go to the battle by its number.
    const intent = {
      type: "intent",
      id: 1,
      move: "right",
      attack: false,
    } as const;
    expect(host.battleInput(2, 9, intent)).toBe("noBattle");
    expect(host.battleInput(3, 1, intent)).toBe("notYourParticipant");
    expect(host.battleInput(2, 1, intent)).toBeNull();
    expect(host.battlePause(3, 1)).toBe("notControlling");
    expect(host.battlePause(2, 1)).toBeNull();
    expect(battle.hold().state).toBe("pausing");
  });

  test("RTT: the last one per player, and samples kept only while a battle runs", () => {
    const { host, timers, opened, finished } = room();
    humanAgainstBot(host);
    host.rtt(2, 31.6);
    expect(host.view().players[1]!.rttMs).toBe(32);
    host.command(1, { type: "start" });
    host.rtt(2, 40);
    host.rtt(3, 50);
    runToEnd(opened[0]!.battle, timers);
    host.rtt(2, 999);
    expect(finished[0]!.summary.rtt).toEqual([
      { player: 2, samples: 1, medianMs: 40, p95Ms: 40 },
      { player: 3, samples: 1, medianMs: 50, p95Ms: 50 },
    ]);
  });
});

describe("the admin's handover (V-4)", () => {
  test("after the handover time disconnected, the one connected longest is the admin", () => {
    const { host, timers } = room();
    let changes = 0;
    host.onChange(() => changes++);
    timers.advance(1000);
    host.disconnect(1);
    timers.advance(adminHandoverMs - 1);
    expect(host.model.admin).toBe(1);
    timers.advance(1);
    expect(host.model.admin).toBe(2);
    expect(changes).toBe(2);
    expect(host.command(2, { type: "clearScore" })).toBeNull();
  });

  test("an admin back in time keeps the role", () => {
    const { host, timers } = room();
    host.disconnect(1);
    timers.advance(adminHandoverMs / 2);
    host.connect(1);
    timers.advance(adminHandoverMs);
    expect(host.model.admin).toBe(1);
  });
});

describe("training (T-1..T-3)", () => {
  test("a private 1×1 against an easy bot in the duel arena, never scored", () => {
    const { host, timers, opened, finished } = room();
    expect(
      host.command(3, { type: "train", dna: "triangle", botDna: "circle" }),
    ).toBeNull();
    expect(opened).toHaveLength(1);
    const { battle, trainee } = opened[0]!;
    expect(trainee).toBe(3);
    expect(host.trainingOf(3)).toBe(battle);
    expect(host.view().training).toEqual([3]);
    expect(host.phase).toBe("waiting");
    const [me, bot] = battle.log.setup.sides.map((s) => s[0]!);
    expect(me).toMatchObject({
      name: "Caio",
      dna: "triangle",
      reaction: "normal",
    });
    expect(bot).toMatchObject({
      name: botName(host.code, 1, 0),
      dna: "circle",
      reaction: "easy",
    });
    expect(battle.log.setup.arena).toEqual(
      arenaCatalog().find((a) => a.name === "duelo-1x1")!.rows,
    );
    expect(battle.log.params).toEqual(host.model.params);
    expect(
      host.battleInput(3, battle.id, { type: "attackOnce", id: 1 }),
    ).toBeNull();
    expect(host.battleInput(2, battle.id, { type: "attackOnce", id: 1 })).toBe(
      "noBattle",
    );
    resume(host, timers, 3);
    runToEnd(battle, timers);
    timers.advance(resultMs);
    expect(finished).toEqual([]);
    expect(host.model.score).toEqual([]);
    expect(host.model.battles).toBe(0);
    // It stays until left or restarted.
    expect(host.trainingOf(3)).toBe(battle);
  });

  test("starts paused; P pauses at once and resumes after the countdown (D42)", () => {
    // The test params have no countdown to the start; the room's do.
    const { host, timers } = room({ ...params, start: { countdownMs: 3000 } });
    host.command(3, { type: "train", dna: "square", botDna: "square" });
    const battle = host.trainingOf(3)!;
    const { countdownMs } = roomParams.pause;
    expect(battle.pause.state).toBe("paused");
    timers.advance(60_000);
    expect(battle.state.tick).toBe(0);
    // D46: the battle's countdown to its start is still to run, and is the
    // resume's: no countdown of the pause's before it.
    expect(host.battlePause(3, battle.id)).toBeNull();
    expect(battle.pause.state).toBeNull();
    const start = countdownTicks(battle.log.params);
    timers.advance((start + 10) * TICK);
    expect(battle.state.tick).toBe(start + 10);
    expect(host.battlePause(3, battle.id)).toBeNull();
    expect(battle.pause.state).toBe("paused");
    timers.advance(60_000);
    expect(battle.state.tick).toBe(start + 10);
    expect(host.battlePause(3, battle.id)).toBeNull();
    expect(battle.pause.state).toBe("resuming");
    // A P during the resume's countdown stops it again, at once.
    expect(host.battlePause(3, battle.id)).toBeNull();
    expect(battle.pause.state).toBe("paused");
    timers.advance(countdownMs);
    expect(battle.state.tick).toBe(start + 10);
    resume(host, timers, 3);
  });

  test("restart and leave", () => {
    const { host, opened } = room();
    host.command(3, { type: "train", dna: "square", botDna: "square" });
    host.command(3, { type: "train", dna: "circle", botDna: "triangle" });
    expect(opened.map((o) => o.battle.id)).toEqual([1, 2]);
    expect(opened[0]!.battle.status).toBe("ended");
    expect(host.trainingOf(3)).toBe(opened[1]!.battle);
    expect(host.command(3, { type: "stopTraining" })).toBeNull();
    expect(opened[1]!.battle.status).toBe("ended");
    expect(host.trainingOf(3)).toBeNull();
    expect(host.command(3, { type: "stopTraining" })).toBe("noBattle");
  });

  test("refused while seated in a running battle; a spectator may train meanwhile", () => {
    const { host } = room();
    humanAgainstBot(host);
    host.command(1, { type: "start" });
    expect(
      host.command(2, { type: "train", dna: "square", botDna: "square" }),
    ).toBe("inBattle");
    expect(
      host.command(3, { type: "train", dna: "square", botDna: "square" }),
    ).toBeNull();
  });

  test("a start with the player seated ends their training (T-2)", () => {
    const { host, opened } = room();
    humanAgainstBot(host);
    host.command(2, { type: "train", dna: "square", botDna: "square" });
    host.command(3, { type: "train", dna: "square", botDna: "square" });
    host.command(1, { type: "start" });
    expect(opened[0]!.battle.status).toBe("ended");
    expect(host.trainingOf(2)).toBeNull();
    expect(host.trainingOf(3)).not.toBeNull();
    expect(host.view().training).toEqual([3]);
  });
});

describe("rooms by code (V-1, V-8)", () => {
  test("a code is 12 Crockford base32 characters of the first 60 bits", () => {
    expect(roomCode(new Uint8Array(8))).toBe("000000000000");
    expect(roomCode(new Uint8Array(8).fill(255))).toBe("ZZZZZZZZZZZZ");
    // 0x0123456789ABCDEF >> 4 = 0x0123456789ABCDE
    const code = roomCode(
      Uint8Array.from([0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef]),
    );
    expect(code).toHaveLength(12);
    expect(BigInt(`0x${"0123456789ABCDE"}`)).toBe(
      [...code].reduce(
        (n, c) => n * 32n + BigInt(CODE_ALPHABET.indexOf(c)),
        0n,
      ),
    );
  });

  test("create, find in any case, refuse an empty name; codes never repeat", () => {
    const { list } = rooms();
    expect(list.create("  ", "h")).toBe("invalidName");
    const a = list.create("Ana", "ha");
    const b = list.create("Bia", "hb");
    if (typeof a === "string" || typeof b === "string")
      throw new Error("refused");
    expect(a.code).not.toBe(b.code);
    expect(list.find(a.code.toLowerCase())).toBe(a);
    expect(list.find("NOPE")).toBeUndefined();
    expect(a.model.players[0]).toMatchObject({
      id: 1,
      name: "Ana",
      tokenHash: "ha",
    });
    expect(a.model.params).toEqual(params);
    expect(a.playerOf("ha")).toBe(1);
    expect(list.all).toEqual([a, b]);
  });

  test("a code already in use is drawn again", () => {
    const timers = new FakeTimers();
    const same = [0, 0, 1];
    let call = 0;
    const list = new Rooms({
      roomParams,
      catalog: arenaCatalog(),
      kits: roomKits(testParams()),
      timers,
      maxCatchUp: 40,
      seed: () => 1,
      isoNow: () => "",
      battleParams: params,
      randomBytes: (n) =>
        Uint8Array.from({ length: n }, (_, i) =>
          i === n - 1 ? (same[call++] ?? 9) << 4 : 0,
        ),
    });
    const a = list.create("Ana", "ha");
    const b = list.create("Bia", "hb");
    if (typeof a === "string" || typeof b === "string")
      throw new Error("refused");
    expect(a.code).toBe("000000000000");
    expect(b.code).toBe("000000000001");
  });

  test("nobody connected for the empty-room time closes the room and its battles", () => {
    const { list, timers } = rooms();
    const idle = list.create("Ana", "ha");
    const used = list.create("Bia", "hb");
    if (typeof idle === "string" || typeof used === "string")
      throw new Error("refused");
    used.connect(1);
    used.command(1, {
      type: "setForm",
      form: {
        arena: "duelo-1x1",
        sides: [0, 1].map(() => [
          { kind: "bot", dna: "circle", preset: "marksman", reaction: "easy" },
        ]),
      },
    });
    let closed = 0;
    used.onClose(() => closed++);
    timers.advance(emptyRoomMs - 1);
    expect(list.find(idle.code)).toBe(idle);
    timers.advance(1);
    expect(list.find(idle.code)).toBeUndefined();
    expect(idle.closed).toBe(true);
    expect(idle.join("Caio", "hc")).toBe("roomClosed");
    // A room whose last player leaves closes after the same time.
    expect(used.command(1, { type: "start" })).toBeNull();
    const battle = used.battle!;
    used.disconnect(1);
    timers.advance(emptyRoomMs - 1);
    expect(list.find(used.code)).toBe(used);
    used.connect(1);
    used.disconnect(1);
    timers.advance(emptyRoomMs - 1);
    expect(closed).toBe(0);
    timers.advance(1);
    expect(closed).toBe(1);
    expect(list.find(used.code)).toBeUndefined();
    expect(battle.status).toBe("ended");
    expect(list.all).toEqual([]);
  });
});
