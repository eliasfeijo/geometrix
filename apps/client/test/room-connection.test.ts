import { describe, expect, it } from "vitest";
import { RECONNECT_MIN_MS, type ConnectionStatus } from "../src/connection.ts";
import {
  RoomConnection,
  roomSocketUrl,
  type RoomFatal,
  type RoomMessage,
  type RoomSocketHandlers,
} from "../src/room/connection.ts";
import { FakeClock } from "./fake-clock.ts";
import { welcome } from "./room-helpers.ts";

type FakeSocket = {
  handlers: RoomSocketHandlers;
  sent: unknown[];
  says(message: unknown): void;
};

function setup() {
  const clock = new FakeClock();
  const sockets: FakeSocket[] = [];
  const messages: RoomMessage[] = [];
  const statuses: ConnectionStatus[] = [];
  const fatal: RoomFatal[] = [];
  const connection = new RoomConnection(
    "ws://test/ws/room",
    {
      message: (m) => messages.push(m),
      status: (s) => statuses.push(s),
      fatal: (r) => fatal.push(r),
    },
    {
      openSocket: (_url, handlers) => {
        const sent: unknown[] = [];
        sockets.push({
          handlers,
          sent,
          says: (m) => handlers.message(JSON.stringify(m)),
        });
        return { send: (d) => sent.push(JSON.parse(d)), close: () => {} };
      },
      setTimeout: clock.set,
      clearTimeout: clock.clear,
    },
  );
  const last = () => sockets.at(-1)!;
  const opened = () => {
    last().handlers.open();
    last().says(welcome());
  };
  return {
    clock,
    sockets,
    messages,
    statuses,
    fatal,
    connection,
    last,
    opened,
  };
}

describe("the room's connection", () => {
  it("answers each ping at once with its number (P10)", () => {
    const t = setup();
    t.opened();
    t.last().says({ type: "ping", n: 41 });
    expect(t.last().sent).toEqual([{ type: "pong", n: 41 }]);
    expect(t.messages.map((m) => m.type)).toEqual(["roomWelcome"]);
  });

  it("resolves each request with its own ack or reject", async () => {
    const t = setup();
    t.opened();
    const start = t.connection.command({ type: "start" });
    const pause = t.connection.battlePause(3);
    expect(t.last().sent).toEqual([
      { type: "roomCommand", ref: 1, command: { type: "start" } },
      { type: "roomBattlePause", ref: 2, battle: 3 },
    ]);
    t.last().says({ type: "reject", ref: 2, reason: "countingDown" });
    t.last().says({ type: "ack", ref: 1, tick: 0 });
    expect(await start).toEqual({ ok: true, tick: 0 });
    expect(await pause).toEqual({ ok: false, reason: "countingDown" });
  });

  it("comes back after a drop, failing what was waiting (V-3)", async () => {
    const t = setup();
    t.opened();
    const waiting = t.connection.command({ type: "stop" });
    t.last().handlers.close(1006, "");
    expect(await waiting).toEqual({ ok: false, reason: "disconnected" });
    expect(await t.connection.command({ type: "stop" })).toEqual({
      ok: false,
      reason: "disconnected",
    });
    expect(t.statuses.at(-1)).toBe("reconnecting");
    t.clock.advance(RECONNECT_MIN_MS);
    expect(t.sockets).toHaveLength(2);
    t.opened();
    expect(t.statuses.at(-1)).toBe("open");
    expect(t.fatal).toEqual([]);
  });

  it.each([
    [4401, "unauthorized", "unauthorized"],
    [4404, "unknownRoom", "unknownRoom"],
    [4404, "roomClosed", "roomClosed"],
  ])("stops for good at close %i %s", (code, reason, expected) => {
    const t = setup();
    t.opened();
    t.last().handlers.close(code, reason);
    t.clock.advance(60_000);
    expect(t.sockets).toHaveLength(1);
    expect(t.fatal).toEqual([expected]);
  });

  it("stops at a server of another protocol", () => {
    const t = setup();
    t.last().handlers.open();
    t.last().says({ ...welcome(), protocol: 11 });
    t.clock.advance(60_000);
    expect(t.fatal).toEqual(["outdated"]);
    expect(t.messages).toEqual([]);
    expect(t.sockets).toHaveLength(1);
  });

  it("builds the socket's URL on the page's host", () => {
    expect(
      roomSocketUrl({ protocol: "https:", host: "x.dev" }, "ABC", "a b"),
    ).toBe("wss://x.dev/ws/room?code=ABC&token=a+b");
  });
});
