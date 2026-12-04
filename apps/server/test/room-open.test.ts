// The open mode (M2 friends' playtest spec section 11, D14, D20, D22): the
// server's own room, which keeps its admin and never closes for being empty;
// the visitors' reach (that room only, no world, the caps); and the admin's
// "expulsar", which refuses the removed player's token from then on.

import { ROOM_CLOSE, type RoomsResponse } from "@geometrix/protocol";
import { afterEach, describe, expect, test } from "vitest";
import { WebSocket } from "ws";
import { DEFAULT_CONFIG } from "../src/config.ts";
import { loadConfig } from "../src/config.ts";
import { Store } from "../src/persistence.ts";
import {
  connect,
  createRoom,
  disconnect,
  handover,
  isRefusal,
  join,
  kick,
  passAdmin,
  seatOf,
  setMode,
  type ModelResult,
  type RoomModel,
} from "../src/room/model.ts";
import { JoinLimiter } from "../src/room/open.ts";
import { SoakRoomClient } from "../src/soak-room-client.ts";
import {
  OPEN_ADMIN_TOKEN,
  testApp,
  testBattleParams,
  testRoomParams,
} from "./helpers.ts";

const OPEN = { title: "Sala Aberta", admin: "Elias" };

let close: (() => Promise<void>) | null = null;
afterEach(async () => {
  await close?.();
  close = null;
});

/** A room of Ana (the admin), Bia and Caio, all connected. */
function trio(open: boolean): RoomModel {
  let m = createRoom(
    "abc",
    { name: "Ana", tokenHash: "a" },
    testBattleParams(),
  );
  if (open) m.open = true;
  for (const [name, hash] of [
    ["Bia", "b"],
    ["Caio", "c"],
  ] as const) {
    const joined = join(m, name, hash);
    if (isRefusal(joined)) throw new Error(joined);
    m = joined.model;
  }
  for (const id of [1, 2, 3]) {
    const next = connect(m, id, id, 60_000);
    if (isRefusal(next)) throw new Error(next);
    m = next;
  }
  return m;
}

function ok(result: ModelResult): RoomModel {
  if (isRefusal(result)) throw new Error(result);
  return result;
}

describe("the model", () => {
  test("an open room's admin keeps the role however long they are away", () => {
    for (const open of [false, true]) {
      const away = ok(disconnect(trio(open), 1, 1000));
      const later = handover(away, 1000 + 10 * 60_000, 60_000);
      expect(later.admin).toBe(open ? 1 : 2);
    }
  });

  test("kick: the admin's, never themselves; the place goes to whoever waits", () => {
    let m = trio(true);
    m = ok(setMode(m, 2, "play"));
    m = ok(setMode(m, 3, "play"));
    // The duel's two places: Bia and Caio.
    expect(seatOf(m, 2)).toBeDefined();
    m = ok(setMode(m, 1, "play")); // Ana waits for a place
    expect(seatOf(m, 1)).toBeUndefined();
    expect(kick(m, 2, 3)).toBe("notAdmin");
    expect(kick(m, 1, 1)).toBe("cannotKickAdmin");
    expect(kick(m, 1, 9)).toBe("unknownPlayer");
    const after = ok(kick(m, 1, 2));
    const bia = after.players.find((p) => p.id === 2)!;
    expect(bia).toMatchObject({ removed: true, mode: "watch" });
    expect(seatOf(after, 2)).toBeUndefined();
    expect(seatOf(after, 1)).toBeDefined();
    expect(kick(after, 1, 2)).toBe("unknownPlayer");
    expect(passAdmin(after, 1, 2)).toBe("unknownPlayer");
    // A removed player who still says "play" takes no place.
    const back = ok(setMode(after, 2, "play"));
    expect(seatOf(back, 2)).toBeUndefined();
  });
});

describe("the config", () => {
  test("GEO_OPEN_ROOM and GEO_OPEN_ADMIN", () => {
    expect(loadConfig({}).openRoom).toBeNull();
    expect(loadConfig({ GEO_OPEN_ROOM: "  " }).openRoom).toBeNull();
    expect(loadConfig({ GEO_OPEN_ROOM: " Sala Aberta " }).openRoom).toEqual({
      title: "Sala Aberta",
      admin: "Admin",
    });
    expect(
      loadConfig({ GEO_OPEN_ROOM: "x", GEO_OPEN_ADMIN: "Elias" }).openRoom,
    ).toEqual({ title: "x", admin: "Elias" });
  });
});

describe("JoinLimiter", () => {
  test("per address, per 60 s", () => {
    let now = 0;
    const limiter = new JoinLimiter(2, () => now);
    expect([limiter.take("a"), limiter.take("a"), limiter.take("a")]).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.take("b")).toBe(true);
    now = 59_999;
    expect(limiter.take("a")).toBe(false);
    now = 60_000;
    expect(limiter.take("a")).toBe(true);
  });
});

/** The app in the open mode, on a store that may hold earlier rooms. */
async function openApp(
  store = new Store(":memory:"),
  roomParams = testRoomParams(),
) {
  roomParams.times.pingTimeoutMs = 1_000_000_000;
  const t = await testApp({ openRoom: OPEN }, store, undefined, roomParams);
  close = t.app.close;
  return t;
}

async function joinAs(
  t: Awaited<ReturnType<typeof openApp>>,
  name: string,
  address = "198.51.100.1",
) {
  const res = await fetch(`${t.base}/api/rooms/sala-aberta/players`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": address,
    },
    body: JSON.stringify({ name }),
  });
  return { status: res.status, body: (await res.json()) as never };
}

describe("the open mode's reach", () => {
  test("the server's room: its address from the name, open, its admin by the link", async () => {
    const t = await openApp();
    expect(t.app.openRoom).toBe("sala-aberta");
    const host = t.app.rooms.find("sala-aberta")!;
    expect(host.model).toMatchObject({ open: true, title: "Sala Aberta" });
    expect(host.model.players[0]!.name).toBe("Elias");
    const config = await (await fetch(`${t.base}/api/config`)).json();
    expect(config).toMatchObject({ openRoom: "sala-aberta" });
    const session = await t.get(
      `/api/rooms/sala-aberta/session?token=${OPEN_ADMIN_TOKEN}`,
    );
    expect(session.status).toBe(200);
  });

  test("no room or world is created, no world reached; the list has only the open room", async () => {
    const t = await openApp();
    expect(await t.post("/api/rooms", { name: "Eve" })).toMatchObject({
      status: 403,
      body: { error: "openMode" },
    });
    expect(await t.post("/api/worlds", {})).toMatchObject({
      status: 403,
      body: { error: "openMode" },
    });
    expect(await t.post("/api/worlds/1/join", {})).toMatchObject({
      status: 403,
    });
    const worlds = await t.get("/api/worlds");
    expect(await worlds.res.json()).toEqual([]);
    const socket = new WebSocket(`${t.base.replace("http", "ws")}/ws`);
    const refused = await new Promise<string>((done) => {
      socket.on("error", (e) => done(e.message));
      socket.on("open", () => done("open"));
    });
    expect(refused).toContain("403");
    const list = (await (
      await fetch(`${t.base}/api/rooms`)
    ).json()) as RoomsResponse;
    expect(list.rooms.map((r) => r.code)).toEqual(["sala-aberta"]);
  });

  test("another room from an earlier run stays out of reach", async () => {
    const store = new Store(":memory:");
    const before = await testApp({}, store);
    await before.post("/api/rooms", {
      name: "Ana",
      room: { title: "Velha", slug: "velha" },
    });
    await before.app.close();
    const t = await openApp(store);
    expect(t.app.rooms.find("velha")).toBeDefined();
    const list = (await (
      await fetch(`${t.base}/api/rooms`)
    ).json()) as RoomsResponse;
    expect(list.rooms.map((r) => r.code)).toEqual(["sala-aberta"]);
    expect(
      (await t.post("/api/rooms/velha/players", { name: "Eve" })).status,
    ).toBe(404);
    expect((await t.get("/api/rooms/velha/battles")).status).toBe(404);
  });

  test("the caps: players in the room, joins per address per minute", async () => {
    const params = testRoomParams();
    params.open.maxPlayers = 5;
    params.open.joinsPerMinute = 2;
    const t = await openApp(undefined, params);
    expect((await joinAs(t, "a1")).status).toBe(201);
    expect((await joinAs(t, "a2")).status).toBe(201);
    expect(await joinAs(t, "a3")).toMatchObject({
      status: 429,
      body: { error: "tooManyJoins" },
    });
    expect((await joinAs(t, "b1", "203.0.113.9")).status).toBe(201);
    t.timers.advance(60_000);
    expect((await joinAs(t, "a3")).status).toBe(201);
    // The admin and four visitors: full.
    expect(await joinAs(t, "c1", "192.0.2.7")).toMatchObject({
      status: 403,
      body: { error: "roomFull" },
    });
  });

  test("it never closes for being empty", async () => {
    const t = await openApp();
    const { emptyRoomMs } = testRoomParams().times;
    t.timers.advance(emptyRoomMs * 3);
    expect(t.app.rooms.find("sala-aberta")?.closed).toBe(false);
  });
});

describe("restarts", () => {
  test("the same room again, with only the newest admin link", async () => {
    const store = new Store(":memory:");
    const first = await testApp({ openRoom: OPEN }, store);
    const visitor = await first.post("/api/rooms/sala-aberta/players", {
      name: "Bia",
    });
    expect(visitor.status).toBe(201);
    // The admin's token as another start would leave it.
    first.app.rooms.find("sala-aberta")!.resetAdminToken("old");
    await first.app.close();
    const t = await openApp(store);
    const host = t.app.rooms.find("sala-aberta")!;
    expect(host.model.players.map((p) => p.name)).toEqual(["Elias", "Bia"]);
    expect(
      (await t.get(`/api/rooms/sala-aberta/session?token=${OPEN_ADMIN_TOKEN}`))
        .status,
    ).toBe(200);
  });

  test("an ordinary room's address is not taken over", async () => {
    const store = new Store(":memory:");
    const before = await testApp({}, store);
    await before.post("/api/rooms", {
      name: "Ana",
      room: { title: "Sala Aberta", slug: "sala-aberta" },
    });
    await before.app.close();
    await expect(testApp({ openRoom: OPEN }, store)).rejects.toThrow(
      /ordinary room/,
    );
  });

  test("without the open mode the room is an ordinary one again", async () => {
    const store = new Store(":memory:");
    const first = await testApp({ openRoom: OPEN }, store);
    await first.app.close();
    const t = await testApp({ ...DEFAULT_CONFIG, openRoom: null }, store);
    close = t.app.close;
    expect(t.app.openRoom).toBeNull();
    expect(t.app.rooms.find("sala-aberta")!.model.open).toBeUndefined();
    expect((await t.post("/api/rooms", { name: "Eve" })).status).toBe(201);
  });
});

describe("expulsar (D22)", () => {
  test("the removed player's sockets close, and their token stays refused", async () => {
    const t = await openApp();
    const joined = await joinAs(t, "Bia");
    const bia = (joined.body as { token: string }).token;
    const ws = t.base.replace("http", "ws");
    const admin = new SoakRoomClient({
      base: ws,
      code: "sala-aberta",
      token: OPEN_ADMIN_TOKEN,
    });
    const player = new SoakRoomClient({
      base: ws,
      code: "sala-aberta",
      token: bia,
    });
    await admin.until(() => admin.room !== null, "the admin's welcome");
    await player.until(() => player.room !== null, "the player's welcome");
    expect(await player.command({ type: "kick", player: 1 })).toBe("notAdmin");
    expect(await admin.command({ type: "kick", player: 1 })).toBe(
      "cannotKickAdmin",
    );
    expect(
      await admin.command({ type: "kick", player: player.playerId }),
    ).toBeNull();
    await player.until(() => false, "the close", 5000).catch(() => undefined);
    expect(player.dropped).toBe(`${ROOM_CLOSE.removed} removed`);
    await admin.until(
      () => admin.room!.players.find((p) => p.id === 2)?.connected === false,
      "the room seeing Bia gone",
    );
    const again = new SoakRoomClient({
      base: ws,
      code: "sala-aberta",
      token: bia,
    });
    await again.until(() => false, "the refusal", 5000).catch(() => undefined);
    expect(again.dropped).toBe(`${ROOM_CLOSE.removed} removed`);
    expect(
      await t.post(`/api/rooms/sala-aberta/answers?token=${bia}`, {
        answers: [],
      }),
    ).toMatchObject({ status: 403, body: { error: "removed" } });
    admin.close();
  });
});
