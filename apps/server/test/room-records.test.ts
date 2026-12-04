// What a room leaves behind (M2 combat mode spec K-1, K-3..K-5, S-5, D26,
// D28, D31, D34; plan sections 6 and 8, F4): the model on every change, each
// scored battle written at its end and replaying to its hash, the counters and
// the score against that replay, the reopening after a restart, the closed
// room's session, the session's routes and the storage a battle takes.

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cellX,
  cellY,
  createBattle,
  replayLog,
  stepBattle,
  type BattleEvent,
  type BattleLog,
} from "@geometrix/battle";
import {
  botsOnly,
  PROTOCOL_VERSION,
  ROOM_CLOSE,
  SESSION_FORMAT,
  type RoomBattleRecord,
  type RoomBattlesResponse,
  type RoomForm,
  type RoomSessionFile,
  type RoomsResponse,
} from "@geometrix/protocol";
import Database from "better-sqlite3";
import { afterAll, afterEach, describe, expect, test } from "vitest";
import { WebSocket } from "ws";
import type { ServerConfig } from "../src/config.ts";
import { battleHash, hashToken } from "../src/hash.ts";
import { Store } from "../src/persistence.ts";
import type { RoomBattle } from "../src/room/battle.ts";
import { seatOf } from "../src/room/model.ts";
import type { RoomHost } from "../src/room/room.ts";
import {
  OPEN_ADMIN_TOKEN,
  testApp,
  testParams,
  testRoomParams,
} from "./helpers.ts";

const scratch = mkdtempSync(join(tmpdir(), "geo-room-records-"));
const questionsFile = join(scratch, "questions.txt");
writeFileSync(questionsFile, "O que confundiu?\n\n  Jogaria de novo?  \n");

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const TICK = 50;
const { resultMs, emptyRoomMs, adminHandoverMs } = testRoomParams().times;

async function server(
  store = new Store(":memory:"),
  config: Partial<ServerConfig> = {},
  params = testParams(),
) {
  const t = await testApp({ questionsFile, ...config }, store, params);
  let open = true;
  const close = async () => {
    if (!open) return;
    open = false;
    await t.app.close();
  };
  cleanups.push(close);
  return { ...t, close };
}

type Server = Awaited<ReturnType<typeof server>>;

/** A room over HTTP with players 1 (admin, "Ana"), 2 and 3, connected. */
async function room(s: Server) {
  const created = await s.post("/api/rooms", { name: "Ana" });
  const { code, token } = created.body as { code: string; token: string };
  const tokens = [token];
  for (const name of ["Bia", "Caio"]) {
    const joined = await s.post(`/api/rooms/${code}/players`, { name });
    tokens.push((joined.body as { token: string }).token);
  }
  const host = s.app.rooms.find(code)!;
  for (const id of [1, 2, 3]) expect(host.connect(id)).toBeNull();
  const json = async <T>(path: string) => {
    const { status, res } = await s.get(`/api/rooms/${code}/${path}`);
    return { status, body: (await res.json()) as T };
  };
  return { code, tokens, host, json };
}

/** Ana (square) and a circle bot against Bia (triangle) and a square bot. */
const FORM: RoomForm = {
  arena: "3x3",
  sides: [
    [
      { kind: "human", player: null, dna: "square", locked: false },
      { kind: "bot", dna: "circle", preset: "marksman", reaction: "hard" },
    ],
    [
      { kind: "human", player: null, dna: "triangle", locked: false },
      { kind: "bot", dna: "square", preset: "frontline", reaction: "hard" },
    ],
  ],
};

function seatTwo(host: RoomHost): void {
  expect(host.command(1, { type: "setForm", form: FORM })).toBeNull();
  expect(host.command(1, { type: "setMode", mode: "play" })).toBeNull();
  expect(host.command(2, { type: "setMode", mode: "play" })).toBeNull();
}

const DIRS = ["up", "right", "down", "left"] as const;

/** A seat's keys at its `k`th press: a fixed pattern. */
function pattern(_: RoomBattle, participant: number, k: number) {
  return {
    move: (k + participant) % 3 === 0 ? null : DIRS[(k + participant) % 4]!,
    attack: (k + participant) % 2 === 0,
  };
}

/** Keys that walk to the nearest enemy and attack it, so a battle goes on. */
function hunt(battle: RoomBattle, participant: number, k: number) {
  const { arena, participants } = battle.state;
  const me = participants.find((p) => p.id === participant);
  if (me === undefined) return null;
  const far = (cell: number) => ({
    x: cellX(arena, cell) - cellX(arena, me.cell),
    y: cellY(arena, cell) - cellY(arena, me.cell),
  });
  const target = participants
    .filter((p) => p.side !== me.side)
    .map((p) => far(p.cell))
    .sort(
      (a, b) => Math.abs(a.x) + Math.abs(a.y) - Math.abs(b.x) - Math.abs(b.y),
    )[0];
  if (target === undefined) return null;
  const across =
    Math.abs(target.x) > Math.abs(target.y) ? k % 5 !== 0 : k % 5 === 0;
  const move: (typeof DIRS)[number] = across
    ? target.x > 0
      ? "right"
      : "left"
    : target.y > 0
      ? "down"
      : "up";
  return { move, attack: k % 2 === 0 };
}

/**
 * Runs the battle to its end, each seated human pressing `keys` about three
 * times a second for the first `busy` ticks, each on its own ticks, and
 * letting go then.
 */
function play(
  s: Server,
  battle: RoomBattle,
  host: RoomHost,
  busy = 600,
  keys: typeof hunt | typeof pattern = pattern,
): void {
  for (let i = 0; i < 20_000 && battle.status === "running"; i++) {
    for (const seat of battle.seats) {
      if (seat.player === null || i > busy) continue;
      const mine = i + seat.participant;
      if (i < busy && mine % 7 !== 0) continue;
      const pressed =
        i === busy
          ? { move: null, attack: false }
          : keys(battle, seat.participant, mine / 7);
      if (pressed === null) continue;
      host.battleInput(seat.player, battle.id, {
        type: "intent",
        id: seat.participant,
        ...pressed,
      });
    }
    s.timers.advance(TICK);
  }
  expect(battle.state.ended).not.toBeNull();
}

function playBattle(s: Server, host: RoomHost): RoomBattle {
  expect(host.command(1, { type: "start" })).toBeNull();
  const battle = host.battle!;
  play(s, battle, host);
  s.timers.advance(resultMs);
  expect(host.phase).toBe("waiting");
  return battle;
}

/** Every event of a log's replay, stepped here from the stored commands. */
function replayed(log: BattleLog): BattleEvent[] {
  const state = createBattle(log.setup, log.params);
  const events: BattleEvent[] = [];
  let next = 0;
  while (state.tick < log.ticks) {
    const entry = log.commands[next];
    const here = entry?.tick === state.tick;
    if (here) next += 1;
    events.push(...stepBattle(state, here ? entry!.commands : []));
  }
  expect(battleHash(state)).toBe(log.finalHash);
  return events;
}

describe("the room's records (K-1, D26, P11)", () => {
  test("the model on every change, a scored battle at its end, nothing for a stop or a training", async () => {
    const s = await server();
    const { code, host } = await room(s);
    expect(s.store.room(code)).toMatchObject({
      closedAt: null,
      createdAt: "2026-11-14T00:00:00.000Z",
      model: host.model,
    });
    seatTwo(host);
    expect(s.store.room(code)!.model).toEqual(host.model);

    expect(host.command(1, { type: "start" })).toBeNull();
    s.timers.advance(5000);
    expect(host.command(1, { type: "stop" })).toBeNull();
    expect(
      host.command(3, { type: "train", dna: "square", botDna: "circle" }),
    ).toBeNull();
    // D42: it starts paused.
    expect(host.battlePause(3, host.trainingOf(3)!.id)).toBeNull();
    s.timers.advance(3000);
    play(s, host.trainingOf(3)!, host, 0);
    expect(s.store.roomBattles(code)).toEqual([]);

    // A battle with inputs, a disconnect, a reconnect and a pause.
    expect(host.command(1, { type: "start" })).toBeNull();
    const battle = host.battle!;
    s.timers.advance(4000);
    expect(host.battlePause(1, 1)).toBeNull();
    s.timers.advance(6000);
    expect(host.battlePause(1, 1)).toBeNull();
    s.timers.advance(4000);
    host.disconnect(2);
    s.timers.advance(1000);
    host.connect(2);
    expect(s.store.roomBattles(code), "nothing while it runs").toEqual([]);
    play(s, battle, host);

    const record = s.store.roomBattle(code, 1)!;
    expect(record.log).toEqual(JSON.parse(JSON.stringify(battle.log)));
    expect(record.summary).toEqual(host.lastResult!.summary);
    expect(battleHash(replayLog(record.log))).toBe(record.log.finalHash);
    expect(s.store.room(code)!.model).toEqual(host.model);

    // Spec section 7: the counters are the events', the score the results'.
    const events = replayed(record.log);
    for (const p of record.summary.participants) {
      const hits = events.flatMap((e) => (e.type === "hit" ? [e] : []));
      const deaths = events.flatMap((e) => (e.type === "died" ? [e] : []));
      expect(p.hits).toBe(hits.filter((e) => e.by.id === p.participant).length);
      expect(p.taken).toBe(
        hits
          .filter((e) => e.target.id === p.participant)
          .reduce((sum, e) => sum + e.damage, 0),
      );
      expect(p.kills).toBe(
        deaths.filter((e) => e.by?.id === p.participant).length,
      );
      expect(p.deaths).toBe(
        deaths.filter((e) => e.participant.id === p.participant).length,
      );
    }
    for (const row of host.model.score) {
      const mine = record.summary.participants.find(
        (p) => p.player === row.player,
      )!;
      expect(row).toEqual({
        player: row.player,
        battles: 1,
        wins: mine.side === record.summary.winnerSide ? 1 : 0,
        kills: mine.kills,
        deaths: mine.deaths,
      });
    }
  }, 30_000);
});

describe("after a restart (K-5, D31)", () => {
  test("an open room reopens with its score and players, nothing running", async () => {
    const file = join(scratch, "restart.db");
    const first = await server(new Store(file));
    const { code, tokens, host } = await room(first);
    seatTwo(host);
    playBattle(first, host);
    const { score } = host.model;
    const result = host.lastResult;
    expect(host.command(1, { type: "start" })).toBeNull();
    first.timers.advance(2000);
    await first.close();
    first.store.close();

    const second = await server(new Store(file));
    cleanups.push(() => second.store.close());
    expect(second.app.roomProblems).toEqual([]);
    const again = second.app.rooms.find(code)!;
    expect(again.phase).toBe("waiting");
    expect(again.battle).toBeNull();
    expect(again.model.score).toEqual(score);
    expect(again.model.form).toEqual(host.model.form);
    expect(again.model.players.map((p) => p.connected)).toEqual([
      false,
      false,
      false,
    ]);
    expect(again.lastResult).toEqual(result);
    expect(seatOf(again.model, 2)).toMatchObject({ side: 1, place: 0 });
    // The tokens bring the players back; the admin away passes the role
    // after the handover time, counted from the restart.
    expect(again.playerOf(hashToken(tokens[1]!))).toBe(2);
    again.connect(2);
    second.timers.advance(adminHandoverMs - 1);
    expect(again.model.admin).toBe(1);
    second.timers.advance(1);
    expect(again.model.admin).toBe(2);
    // The battle the restart cut is gone: the next one takes its number.
    again.connect(1);
    expect(again.command(2, { type: "start" })).toBeNull();
    expect(again.battle!.id).toBe(2);
    play(second, again.battle!, again, 0);
    expect(second.store.roomBattles(code).map((b) => b.n)).toEqual([1, 2]);
  }, 30_000);

  test("the open room's bots' battle: recorded, marked, replays (P's D34)", async () => {
    const s = await server(new Store(":memory:"), {
      openRoom: { title: "Sala Aberta", admin: "Elias" },
    });
    const host = s.app.rooms.find("sala-aberta")!;
    expect(host.connect(1)).toBeNull();
    s.timers.advance(testRoomParams().open.startDelayMs);
    const battle = host.battle!;
    expect(battle.seats.every((seat) => seat.player === null)).toBe(true);
    play(s, battle, host);
    s.timers.advance(resultMs);
    const { res } = await s.get(
      `/api/rooms/sala-aberta/session?token=${OPEN_ADMIN_TOKEN}`,
    );
    const file = (await res.json()) as RoomSessionFile;
    expect(file.battles.map((b) => b.n)).toEqual([1]);
    expect(botsOnly(file.battles[0]!.summary)).toBe(true);
    replayed(file.battles[0]!.log);
    expect(host.model.score).toEqual([]);
  });

  test("rules this version no longer takes go back to a new room's", async () => {
    const store = new Store(":memory:");
    const first = await server(store);
    const { code } = await room(first);
    await first.close();
    const { model } = store.room(code)!;
    (model.params as { tick?: unknown }).tick = undefined;
    store.saveRoom(code, "", model);
    const second = await server(store);
    expect(second.app.roomProblems).toHaveLength(1);
    expect(second.app.rooms.find(code)!.model.params.inactivity.timeoutMs).toBe(
      30_000,
    );
  });

  test("a room that emptied stays closed, and its session readable (S-5)", async () => {
    const store = new Store(":memory:");
    const first = await server(store);
    const { code, tokens, host } = await room(first);
    seatTwo(host);
    playBattle(first, host);
    for (const id of [1, 2, 3]) host.disconnect(id);
    first.timers.advance(emptyRoomMs);
    expect(host.closed).toBe(true);
    expect(store.room(code)!.closedAt).not.toBeNull();
    await first.close();

    const second = await server(store);
    expect(second.app.rooms.find(code)).toBeUndefined();
    expect(
      await second.post(`/api/rooms/${code}/players`, { name: "Duda" }),
    ).toMatchObject({ status: 404, body: { error: "roomClosed" } });
    const closed = await new Promise<[number, string]>((done) => {
      const socket = new WebSocket(
        `${second.base.replace("http", "ws")}/ws/room?code=${code}&token=${tokens[0]}`,
      );
      socket.on("close", (c, reason) => done([c, reason.toString()]));
    });
    expect(closed).toEqual([ROOM_CLOSE.noRoom, "roomClosed"]);
    const list = await second.get(`/api/rooms/${code}/battles`);
    expect(list.status).toBe(200);
    expect(
      ((await list.res.json()) as RoomBattlesResponse).room.closedAt,
    ).not.toBeNull();
    expect((await second.get(`/api/rooms/${code}/battles/1`)).status).toBe(200);
    // D53: the lobby lists it, with no token's trace.
    const { rooms } = (await (
      await second.get("/api/rooms")
    ).res.json()) as RoomsResponse;
    expect(rooms.find((r) => r.code === code)).toMatchObject({ battles: 1 });
    expect(JSON.stringify(rooms)).not.toContain("token");
    expect(
      (await second.get(`/api/rooms/${code}/session?token=${tokens[0]}`))
        .status,
    ).toBe(200);
    expect(
      await second.post(`/api/rooms/${code}/answers?token=${tokens[0]}`, {
        answers: ["a", "b"],
      }),
    ).toMatchObject({ status: 404, body: { error: "roomClosed" } });
  }, 30_000);
});

describe("a room's name and address (D54)", () => {
  test("an address taken by any room, open or closed, is refused and its session kept", async () => {
    const store = new Store(":memory:");
    const first = await server(store);
    const named = { title: "Final de Sábado", slug: "final-de-sabado" };
    const create = (s: typeof first, name: string, wanted = named) =>
      s.post("/api/rooms", { name, room: wanted });
    expect(await create(first, "Ana")).toMatchObject({
      status: 201,
      body: { code: "final-de-sabado" },
    });
    expect(await create(first, "Bia")).toMatchObject({
      status: 409,
      body: { error: "slugTaken" },
    });
    expect(
      await create(first, "Bia", { title: "x", slug: "Não vale" }),
    ).toMatchObject({ status: 400, body: { error: "invalidSlug" } });
    const host = first.app.rooms.find("FINAL-DE-SABADO")!;
    expect(host.view().title).toBe("Final de Sábado");
    host.disconnect(1);
    first.timers.advance(emptyRoomMs);
    expect(host.closed).toBe(true);
    await first.close();

    const second = await server(store);
    expect(await create(second, "Caio")).toMatchObject({ status: 409 });
    const list = await second.get("/api/rooms/final-de-sabado/battles");
    expect(await list.res.json()).toMatchObject({
      room: { title: "Final de Sábado", players: [{ name: "Ana" }] },
    });
  });
});

describe("the session's routes (P9, P13, K-3, K-4, D28, D34)", () => {
  test("the battles, one log, the admin's file and the questionnaire", async () => {
    const s = await server();
    const { code, tokens, host, json } = await room(s);
    const [ana, bia, caio] = tokens as [string, string, string];
    seatTwo(host);
    playBattle(s, host);

    const list = await json<RoomBattlesResponse>("battles");
    expect(list.status).toBe(200);
    expect(list.body.session).toMatchObject({
      momentLeadInMs: 3000,
      previewSpeed: 8,
      badges: { multiKill: 3, scores: { multiKill: 500 } },
    });
    expect(list.body.room).toMatchObject({
      code,
      closedAt: null,
      players: [
        { id: 1, name: "Ana" },
        { id: 2, name: "Bia" },
        { id: 3, name: "Caio" },
      ],
      score: host.model.score,
    });
    expect(list.body.battles).toHaveLength(1);
    expect(list.body.battles[0]).not.toHaveProperty("log");
    expect(JSON.stringify(list.body)).not.toMatch(/token/i);

    const one = await json<RoomBattleRecord>("battles/1");
    expect(battleHash(replayLog(one.body.log))).toBe(one.body.log.finalHash);
    expect(await json("battles/2")).toMatchObject({
      status: 404,
      body: { error: "unknownBattle" },
    });
    expect((await s.get("/api/rooms/000000000000/battles")).status).toBe(404);

    // D34: not for a player seated in the running battle.
    expect(host.command(1, { type: "start" })).toBeNull();
    expect(await json(`battles/1?token=${bia}`)).toMatchObject({
      status: 409,
      body: { error: "inBattle" },
    });
    expect((await json(`battles/1?token=${caio}`)).status).toBe(200);
    expect(host.command(1, { type: "stop" })).toBeNull();
    expect((await json(`battles/1?token=${bia}`)).status).toBe(200);

    expect(await json("questions")).toMatchObject({
      status: 200,
      body: { questions: ["O que confundiu?", "Jogaria de novo?"] },
    });
    const answer = (token: string, answers: string[]) =>
      s.post(`/api/rooms/${code}/answers?token=${token}`, { answers });
    expect((await answer(bia, ["nada", "sim"])).status).toBe(201);
    expect((await answer(bia, ["a guarda", "sim"])).status).toBe(201);
    expect((await answer(ana, ["", "talvez"])).status).toBe(201);
    expect(await answer(ana, ["só uma"])).toMatchObject({ status: 400 });
    expect(await answer("wrong", ["a", "b"])).toMatchObject({
      status: 401,
      body: { error: "unauthorized" },
    });

    expect(await json("session")).toMatchObject({ status: 401 });
    expect(await json(`session?token=${bia}`)).toMatchObject({
      status: 403,
      body: { error: "notAdmin" },
    });
    const file = await json<RoomSessionFile>(`session?token=${ana}`);
    expect(file.body).toMatchObject({
      format: SESSION_FORMAT,
      protocol: PROTOCOL_VERSION,
      answers: [
        { player: 1, name: "Ana", answers: ["", "talvez"] },
        { player: 2, name: "Bia", answers: ["a guarda", "sim"] },
      ],
    });
    expect(file.body.battles).toEqual([one.body]);
    expect(JSON.stringify(file.body)).not.toMatch(/token/i);
  }, 30_000);

  test("no questions file means no questions", async () => {
    const s = await server(undefined, {
      questionsFile: join(scratch, "none.txt"),
    });
    const { json } = await room(s);
    expect((await json("questions")).body).toEqual({ questions: [] });
  });
});

describe("storage (spec section 7)", () => {
  test("a 5 × 5 of two minutes with ten humans, per battle-minute", async () => {
    // HP far above the world's, so the battle lasts; the keys stop at two
    // minutes and the inactivity clock ends it.
    const params = testParams();
    for (const dna of ["square", "triangle", "circle"] as const) {
      (params.hp.dna[dna] as { max: number }).max *= 20;
    }
    const file = join(scratch, "storage.db");
    const s = await server(new Store(file), {}, params);
    const reader = new Database(file, { readonly: true });
    cleanups.push(() => void reader.close());
    const size = () =>
      Number(reader.pragma("page_count", { simple: true })) *
      Number(reader.pragma("page_size", { simple: true }));
    const created = await s.post("/api/rooms", { name: "P1" });
    const { code } = created.body as { code: string };
    for (let i = 2; i <= 10; i++) {
      await s.post(`/api/rooms/${code}/players`, { name: `P${i}` });
    }
    const host = s.app.rooms.find(code)!;
    const dnas = [
      "square",
      "triangle",
      "circle",
      "square",
      "triangle",
    ] as const;
    const side = () =>
      dnas.map((dna) => ({
        kind: "human" as const,
        player: null,
        dna,
        locked: false,
      }));
    for (let id = 1; id <= 10; id++) host.connect(id);
    expect(
      host.command(1, {
        type: "setForm",
        form: { arena: "5x5", sides: [side(), side()] },
      }),
    ).toBeNull();
    for (let id = 1; id <= 10; id++) {
      host.command(id, { type: "setMode", mode: "play" });
    }
    const before = size();
    expect(host.command(1, { type: "start" })).toBeNull();
    play(s, host.battle!, host, 2400, hunt);
    const grown = size() - before;
    const { log, summary } = s.store.roomBattle(code, 1)!;
    const minutes = log.ticks / 20 / 60;
    const bytes =
      JSON.stringify(log.setup).length +
      JSON.stringify(log.params).length +
      JSON.stringify(summary).length +
      log.commands.reduce(
        (sum, t) => sum + JSON.stringify(t.commands).length,
        0,
      );
    console.log(
      `room storage: 5x5 of ${(minutes * 60).toFixed(0)} s, ${log.commands.length} ticks with commands, ${bytes} bytes of JSON, ${Math.round(bytes / minutes / 1024)} KB per battle-minute; database +${Math.round(grown / 1024)} KB, ${Math.round(grown / minutes / 1024)} KB per battle-minute`,
    );
    expect(minutes).toBeGreaterThanOrEqual(2);
    expect(grown / minutes).toBeLessThan(400 * 1024);
    expect(bytes / minutes).toBeLessThan(200 * 1024);
  }, 30_000);
});
