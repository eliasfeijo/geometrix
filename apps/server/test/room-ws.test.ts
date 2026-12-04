// A room over real sockets, headless (M2 combat mode spec V-1..V-3, B-1..B-6,
// D21, D22, T-1; plan sections 6 and 12, F3): create and join over HTTP, play
// battles through /ws/room with a disconnect and a reconnect, a pause, a stop
// and a training. The server's clock is the test's, so a battle moves only
// when the test advances it.

import { battleView, replayLog } from "@geometrix/battle";
import {
  applyBattleDelta,
  PROTOCOL_VERSION,
  ROOM_CLOSE,
  type RoomClientMessage,
  type RoomCommand,
  type RoomForm,
  type RoomServerMessage,
  botName,
} from "@geometrix/protocol";
import { afterEach, describe, expect, test } from "vitest";
import { WebSocket } from "ws";
import { battleHash } from "../src/hash.ts";
import { seatOf } from "../src/room/model.ts";
import type { FinishedBattle } from "../src/room/room.ts";
import { testApp, testRoomParams } from "./helpers.ts";

let close: (() => Promise<void>) | null = null;
afterEach(async () => {
  await close?.();
  close = null;
});

type Of<T extends RoomServerMessage["type"]> = Extract<
  RoomServerMessage,
  { type: T }
>;

/** A client of the room's socket that keeps every message it gets. */
async function connect(base: string, code: string, token: string) {
  const socket = new WebSocket(
    `${base.replace("http", "ws")}/ws/room?code=${code}&token=${token}`,
  );
  const messages: RoomServerMessage[] = [];
  const waiters: (() => void)[] = [];
  const wake = () => {
    for (const w of waiters.splice(0)) w();
  };
  socket.on("message", (data) => {
    messages.push(JSON.parse(data.toString()) as RoomServerMessage);
    wake();
  });
  const closed = new Promise<{ code: number; reason: string }>((done) =>
    socket.on("close", (code, reason) => {
      done({ code, reason: reason.toString() });
    }),
  );
  const until = async <T>(find: () => T | undefined): Promise<T> => {
    for (;;) {
      const found = find();
      if (found !== undefined) return found;
      await new Promise<void>((done) => waiters.push(done));
    }
  };
  /** The first message of `type` from index `from`. */
  const next = <T extends RoomServerMessage["type"]>(type: T, from = 0) =>
    until(() => messages.slice(from).find((m) => m.type === type) as Of<T>);
  const all = <T extends RoomServerMessage["type"]>(type: T, from = 0) =>
    messages.slice(from).filter((m) => m.type === type) as Of<T>[];
  const last = <T extends RoomServerMessage["type"]>(type: T) =>
    all(type).at(-1)!;
  let ref = 0;
  /** Sends a message and waits for its ack ("ok") or reject reason. */
  const request = async (body: Record<string, unknown>) => {
    const mine = ++ref;
    socket.send(JSON.stringify({ ...body, ref: mine }));
    const answer = await until(
      () =>
        messages.find(
          (m) => (m.type === "ack" || m.type === "reject") && m.ref === mine,
        ) as Of<"ack"> | Of<"reject"> | undefined,
    );
    return answer.type === "ack" ? "ok" : answer.reason;
  };
  const command = (command: RoomCommand) =>
    request({ type: "roomCommand", command });
  const send = (message: RoomClientMessage) =>
    socket.send(JSON.stringify(message));
  /** Waits until everything the server sent before now has arrived. */
  const flush = () => request({ type: "barrier" });
  /** The view of the battle on screen: its last opening and the frames after. */
  const screen = () => {
    const at = messages.findLastIndex((m) => m.type === "roomBattleOpen");
    const open = messages[at] as Of<"roomBattleOpen">;
    let view = open.view;
    for (const frame of all("battleFrame", at)) {
      view = applyBattleDelta(view, frame.delta);
    }
    return { open, view };
  };
  await next("roomWelcome");
  return {
    socket,
    messages,
    closed,
    next,
    all,
    last,
    request,
    command,
    send,
    flush,
    screen,
    until,
  };
}

type Client = Awaited<ReturnType<typeof connect>>;

/**
 * The tests move the clock in synchronous loops, where no pong can come back:
 * only the ping timeout's own test runs with the shipped one (D36).
 */
function patient() {
  const params = testRoomParams();
  params.times.pingTimeoutMs = 1_000_000_000;
  return params;
}

async function room(roomParams = patient()) {
  const t = await testApp({}, undefined, undefined, roomParams);
  close = t.app.close;
  const created = await t.post("/api/rooms", { name: "Ana" });
  const { code, token } = created.body as { code: string; token: string };
  const tokens = [token];
  for (const name of ["Bia", "Caio"]) {
    const joined = await t.post(`/api/rooms/${code}/players`, { name });
    tokens.push((joined.body as { token: string }).token);
  }
  const host = t.app.rooms.find(code)!;
  const finished: FinishedBattle[] = [];
  host.onFinished((battle) => finished.push(battle));
  const clients: Client[] = [];
  for (const each of tokens) clients.push(await connect(t.base, code, each));
  const [ana, bia, caio] = clients as [Client, Client, Client];
  const join = (i: number) => connect(t.base, code, tokens[i]!);
  /** Waits until the server saw a player's last socket close. */
  const leave = async (client: Client, player: number) => {
    const from = ana.messages.length;
    client.socket.close();
    await ana.until(() =>
      ana
        .all("roomState", from)
        .find((m) => !m.room.players[player - 1]!.connected),
    );
  };
  return { ...t, code, tokens, host, finished, ana, bia, caio, join, leave };
}

/** Two against two in the 3x3 arena: Ana and Bia, each with a bot. */
const FORM: RoomForm = {
  arena: "3x3",
  sides: [
    [
      { kind: "human", player: null, dna: "square", locked: false },
      { kind: "bot", dna: "circle", preset: "marksman", reaction: "normal" },
    ],
    [
      { kind: "human", player: null, dna: "triangle", locked: false },
      { kind: "bot", dna: "square", preset: "frontline", reaction: "hard" },
    ],
  ],
};

async function seated(roomParams = patient()) {
  const r = await room(roomParams);
  expect(await r.ana.command({ type: "setForm", form: FORM })).toBe("ok");
  expect(await r.ana.command({ type: "setMode", mode: "play" })).toBe("ok");
  expect(await r.bia.command({ type: "setMode", mode: "play" })).toBe("ok");
  return r;
}

describe("/ws/room", () => {
  test("welcomes with the room, and sends it whole on every change", async () => {
    const { ana, bia, caio } = await room();
    const welcome = await bia.next("roomWelcome");
    expect(welcome).toMatchObject({
      protocol: PROTOCOL_VERSION,
      playerId: 2,
      presets: ["frontline", "marksman", "skirmisher"],
      resultMs: 45000,
      pauseCountdownMs: 3000,
    });
    expect(welcome.arenas.map((a) => a.name)).toContain("duelo-1x1");
    expect(welcome.defaultParams.inactivity.timeoutMs).toBe(30_000);
    expect(welcome.room).toMatchObject({
      admin: 1,
      phase: "waiting",
      startIssue: "humanPlaceEmpty",
    });
    expect(JSON.stringify(welcome)).not.toMatch(/token/i);
    await ana.flush();
    expect(ana.last("roomState").room.players.map((p) => p.connected)).toEqual([
      true,
      true,
      true,
    ]);
    expect(await caio.command({ type: "setMode", mode: "play" })).toBe("ok");
    await bia.flush();
    expect(bia.last("roomState").room.form.sides[0]![0]).toMatchObject({
      player: 3,
    });
    expect(await bia.command({ type: "start" })).toBe("notAdmin");
    expect(await bia.request({ type: "nonsense" })).toBe("invalidMessage");
    expect(await ana.command({ type: "setParams", params: { tick: 1 } })).toBe(
      "invalidParams",
    );
  });

  test("plays a battle with an input, a disconnect, a reconnect and a pause", async () => {
    const r = await seated();
    const { host, timers, ana, bia, caio } = r;
    expect(await ana.command({ type: "start" })).toBe("ok");
    const battle = host.battle!;
    for (const client of [ana, bia, caio]) {
      const open = await client.next("roomBattleOpen");
      expect(open).toMatchObject({
        battle: 1,
        training: false,
        arenaName: "3x3",
      });
      expect(open.seats.map((s) => [s.name, s.player, s.reaction])).toEqual([
        ["Ana", 1, null],
        [botName(host.code, 0, 1), null, "normal"],
        ["Bia", 2, null],
        [botName(host.code, 1, 1), null, "hard"],
      ]);
    }
    const now = () => JSON.stringify(battleView(battle.state));
    const seen = async (client: Client) => {
      await client.flush();
      return JSON.stringify(client.screen().view);
    };
    timers.advance(4000);
    expect(await seen(caio)).toBe(now());

    // B-2: only one's own participant.
    const input = (id: number) => ({
      type: "roomBattleInput",
      battle: 1,
      command: { type: "intent", id, move: "down", attack: false },
    });
    expect(await bia.request(input(3))).toBe("ok");
    expect(await bia.request(input(1))).toBe("notYourParticipant");
    expect(await caio.request(input(3))).toBe("notYourParticipant");
    expect(await bia.request({ ...input(3), battle: 9 })).toBe("noBattle");

    // D22: the gambits play for Bia while away; a second tab keeps her there.
    const second = await r.join(1);
    bia.socket.close();
    await bia.closed;
    await second.flush();
    expect(host.model.players[1]!.connected).toBe(true);
    await r.leave(second, 2);
    timers.advance(1000);
    expect(battle.state.participants.find((p) => p.id === 3)!.controller).toBe(
      "gambits",
    );
    const back = await r.join(1);
    const open = await back.next("roomBattleOpen");
    expect(open.view.tick).toBe(battle.state.tick);
    timers.advance(1000);
    expect(battle.state.participants.find((p) => p.id === 3)!.controller).toBe(
      "human",
    );
    expect(await seen(back)).toBe(now());
    expect(await seen(caio)).toBe(now());

    // B-6: the pause, to every screen and to one that connects while held.
    expect(await caio.request({ type: "roomBattlePause", battle: 1 })).toBe(
      "notControlling",
    );
    expect(await ana.request({ type: "roomBattlePause", battle: 1 })).toBe(
      "ok",
    );
    expect((await caio.next("roomHold")).state).toBe("pausing");
    expect(await back.request({ type: "roomBattlePause", battle: 1 })).toBe(
      "countingDown",
    );
    timers.advance(3000);
    const held = battle.state.tick;
    timers.advance(10_000);
    expect(battle.state.tick).toBe(held);
    const late = await r.join(2);
    expect(await late.next("roomHold")).toMatchObject({
      battle: 1,
      state: "paused",
      remainingMs: null,
      by: 1,
    });
    expect(await back.request({ type: "roomBattlePause", battle: 1 })).toBe(
      "ok",
    );
    timers.advance(3100);
    await late.flush();
    expect(late.last("roomHold").state).toBeNull();
    expect(battle.state.tick).toBeGreaterThan(held);

    // To the end: the result to everyone, then back to the room (D23).
    for (let i = 0; i < 6000 && host.phase === "running"; i++) {
      timers.advance(50);
    }
    expect(host.phase).toBe("result");
    expect(await seen(caio)).toBe(now());
    const result = await caio.next("roomResult");
    expect(result).toMatchObject({
      battle: 1,
      training: false,
      remainingMs: 45_000,
    });
    expect(result.summary.arena).toBe("3x3");
    expect(caio.last("roomState").room.phase).toBe("result");
    expect(r.finished).toHaveLength(1);
    const { log } = r.finished[0]!;
    expect(battleHash(replayLog(log))).toBe(log.finalHash);
    expect(
      log.commands.length,
      "the log has the control commands and the input",
    ).toBeGreaterThan(0);
    // P's D29: a spectator's new socket gets the result, with the time left,
    // but lands in the room; a fighter's gets the screen with it.
    timers.advance(10_000);
    const after = await r.join(2);
    await after.flush();
    expect(after.all("roomBattleOpen")).toHaveLength(0);
    expect(after.last("roomResult")).toMatchObject({
      battle: 1,
      remainingMs: 35_000,
    });
    const fighter = await r.join(1);
    await fighter.flush();
    expect(fighter.screen().view.ended).not.toBeNull();
    expect(fighter.last("roomResult").remainingMs).toBe(35_000);
    fighter.socket.close();
    timers.advance(35_000);
    await after.flush();
    expect(after.last("roomState").room).toMatchObject({
      phase: "waiting",
      battle: null,
    });
    expect(after.last("roomState").room.score.map((s) => s.battles)).toEqual([
      1, 1,
    ]);
  }, 30_000);

  test("stops a battle with nothing counted, and trains apart from it", async () => {
    const { host, timers, ana, bia, caio, finished } = await seated();
    expect(await ana.command({ type: "start" })).toBe("ok");
    timers.advance(2000);
    expect(
      await bia.command({ type: "train", dna: "square", botDna: "circle" }),
    ).toBe("inBattle");

    // T-1, D21: a spectator trains while the battle runs and sees only that.
    await caio.flush();
    const from = caio.messages.length;
    expect(
      await caio.command({ type: "train", dna: "circle", botDna: "square" }),
    ).toBe("ok");
    const training = await caio.next("roomBattleOpen", from);
    expect(training).toMatchObject({ training: true, arenaName: "duelo-1x1" });
    const open = caio.messages.indexOf(training);
    // D42: it starts paused, and says so; P resumes it after the countdown.
    expect(await caio.next("roomHold", open)).toMatchObject({
      battle: training.battle,
      state: "paused",
    });
    const resume = async (client: Client, battle: number) => {
      expect(await client.request({ type: "roomBattlePause", battle })).toBe(
        "ok",
      );
      timers.advance(3000);
    };
    await resume(caio, training.battle);
    timers.advance(2000);
    await caio.flush();
    expect(JSON.stringify(caio.screen().view)).toBe(
      JSON.stringify(battleView(host.trainingOf(3)!.state)),
    );
    expect(
      caio
        .all("battleFrame", open)
        .every((f) => f.battleId === training.battle),
    ).toBe(true);
    // The others get none of the training's frames.
    await ana.flush();
    expect(ana.all("roomBattleOpen")).toHaveLength(1);
    expect(JSON.stringify(ana.screen().view)).toBe(
      JSON.stringify(battleView(host.battle!.state)),
    );

    // Leaving the training brings back the room's battle, as it is now.
    const leaving = caio.messages.length;
    expect(await caio.command({ type: "stopTraining" })).toBe("ok");
    expect(await caio.next("roomBattleOpen", leaving)).toMatchObject({
      battle: 1,
      training: false,
    });
    timers.advance(1000);
    await caio.flush();
    expect(JSON.stringify(caio.screen().view)).toBe(
      JSON.stringify(battleView(host.battle!.state)),
    );

    // B-5: the stop counts nothing.
    expect(await ana.command({ type: "stop" })).toBe("ok");
    await caio.flush();
    expect(caio.last("roomState").room).toMatchObject({
      phase: "waiting",
      battle: null,
      score: [],
    });
    expect(finished).toHaveLength(0);
    expect(caio.all("roomResult")).toHaveLength(0);

    // A training's end gives its result to its player only; a start with the
    // player seated ends their training (T-2).
    expect(
      await bia.command({ type: "train", dna: "square", botDna: "square" }),
    ).toBe("ok");
    await resume(bia, host.trainingOf(2)!.id);
    for (let i = 0; i < 6000 && host.trainingOf(2)!.status === "running"; i++) {
      timers.advance(50);
    }
    expect(await bia.next("roomResult")).toMatchObject({ training: true });
    await ana.flush();
    expect(ana.all("roomResult")).toHaveLength(0);
    const started = bia.messages.length;
    expect(await ana.command({ type: "start" })).toBe("ok");
    expect(await bia.next("roomBattleOpen", started)).toMatchObject({
      training: false,
    });
    expect(host.trainingOf(2)).toBeNull();
  }, 30_000);

  test("measures each player's RTT, and keeps a battle's for its summary", async () => {
    const r = await seated();
    const { host, timers, ana, bia, caio } = r;
    // Ana and Bia answer each ping 40 and 120 ms after it; Caio never does.
    const answer = async (client: Client, from: number, after: number) => {
      const ping = await client.next("ping", from);
      timers.advance(after);
      client.send({ type: "pong", n: ping.n });
      await client.flush();
    };
    await answer(ana, 0, 40);
    expect(host.view().players[0]!.rttMs).toBe(40);
    expect(await ana.command({ type: "start" })).toBe("ok");
    for (let i = 0; i < 3; i++) {
      await ana.flush();
      await bia.flush();
      const from = [ana.messages.length, bia.messages.length] as const;
      // The next round of pings, sent as the clock reaches it.
      timers.advance(2000 - (timers.now() % 2000));
      await answer(ana, from[0], 40);
      await answer(bia, from[1], 80);
    }
    // The state with those RTTs goes out with the next round.
    timers.advance(2000 - (timers.now() % 2000));
    await caio.flush();
    expect(caio.last("roomState").room.players.map((p) => p.rttMs)).toEqual([
      40,
      // Bia's pong came 80 ms after Ana's.
      120,
      null,
    ]);
    // A pong for no ping, or a second one, changes nothing.
    bia.send({ type: "pong", n: 999 });
    await bia.flush();
    expect(host.view().players[1]!.rttMs).toBe(120);
    for (let i = 0; i < 6000 && host.phase === "running"; i++) {
      timers.advance(50);
    }
    const { summary } = await caio.next("roomResult");
    expect(summary.rtt).toEqual([
      { player: 1, samples: 3, medianMs: 40, p95Ms: 40 },
      { player: 2, samples: 3, medianMs: 120, p95Ms: 120 },
    ]);
  }, 30_000);

  test("drops a socket that answers no ping for 6 s, as a closed one (D36)", async () => {
    const r = await seated(testRoomParams());
    const { host, timers, ana, bia, caio } = r;
    expect(await ana.command({ type: "start" })).toBe("ok");
    const creep = () =>
      host.battle!.state.participants.find((p) => p.id === 3)!;
    /** Ana and Caio answer the latest ping; Bia only one never sent. */
    const answer = async () => {
      for (const client of [ana, caio]) {
        await client.flush();
        client.send({ type: "pong", n: client.last("ping").n });
        await client.flush();
      }
      await bia.flush();
      bia.send({ type: "pong", n: 999 });
      await bia.flush();
    };
    await answer();
    for (const step of [2000, 2000]) {
      timers.advance(step);
      await answer();
    }
    timers.advance(1999);
    expect(host.model.players[1]!.connected).toBe(true);
    expect(creep().controller).toBe("human");
    timers.advance(1);
    expect(host.model.players.map((p) => p.connected)).toEqual([
      true,
      false,
      true,
    ]);
    expect((await bia.closed).code).toBe(1006);
    // B-3: the creep goes to its gambits, and the player takes it back.
    timers.advance(100);
    expect(creep().controller).toBe("gambits");
    expect(seatOf(host.model, 2)).toBeDefined();
    const back = await r.join(1);
    timers.advance(100);
    expect(creep().controller).toBe("human");
    back.socket.close();
  }, 30_000);

  test("refuses a bad token or code, and closes an empty room", async () => {
    const r = await room();
    const open = (query: string) =>
      new Promise<number>((done) => {
        const socket = new WebSocket(
          `${r.base.replace("http", "ws")}/ws/room?${query}`,
        );
        socket.on("close", (code) => done(code));
      });
    expect(await open(`code=${r.code}&token=wrong`)).toBe(
      ROOM_CLOSE.unauthorized,
    );
    expect(await open(`code=000000000000&token=${r.tokens[0]}`)).toBe(
      ROOM_CLOSE.noRoom,
    );
    await r.leave(r.bia, 2);
    await r.leave(r.caio, 3);
    r.ana.socket.close();
    await r.ana.closed;
    // The server's side of the close arrives on its own time.
    while (r.host.model.players[0]!.connected) {
      await new Promise((done) => setImmediate(done));
    }
    r.timers.advance(600_000);
    expect(r.host.closed).toBe(true);
    expect(await open(`code=${r.code}&token=${r.tokens[0]}`)).toBe(
      ROOM_CLOSE.noRoom,
    );
  });
});
