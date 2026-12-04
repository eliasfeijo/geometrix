// The room's socket (M2 combat mode spec V-3, B-2, B-6, D21, T-1; plan
// section 6, P8): a client connects to /ws/room?code=…&token=…, gets the
// welcome with the whole room, then sends commands, inputs and P and gets an
// ack or a reject. The whole room goes to every socket on any change.
//
// A socket's screen is its player's training, else the room's battle while it
// runs or shows its result: when that changes (a start, a training, a
// connection mid-battle) the socket gets the battle's opening with the view
// now, then its frames and holds. So a player in training gets only the
// training's. Frames are serialized once for all the sockets that show them.
//
// The socket compresses its messages (D38, WebSocket permessage-deflate),
// keeping the context between them, since a battle's frames repeat each other.
// It is done per socket, off the event loop; the world's /ws has none.
//
// A player is connected while any of their sockets is open.
//
// RTT (P10): the server pings every socket on connecting and every `pingMs`,
// and times the pong through the same path the game takes (a control-frame
// ping may be answered by a proxy). Each sample goes to the room, which keeps
// a battle's; the room's state goes out again, at most once per `pingMs`,
// when the RTTs it shows moved. A socket that answers no ping for
// `pingTimeoutMs` is dropped as a closed one (D36): a dead tunnel closes
// nothing by itself.

import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import type { BattleParams } from "@geometrix/battle";
import {
  parseRoomClientMessage,
  PROTOCOL_VERSION,
  ROOM_CLOSE,
  ROOM_PRESETS,
  type RoomArena,
  type RoomClientMessage,
  type RoomServerMessage,
} from "@geometrix/protocol";
import { WebSocket, WebSocketServer } from "ws";
import { hashToken } from "../hash.ts";
import type { Timers } from "../loop.ts";
import type { RoomBattle } from "./battle.ts";
import type { RoomHost } from "./room.ts";
import type { Rooms } from "./rooms.ts";

/** The longest message a client sends is an imported params file. */
const MAX_MESSAGE_BYTES = 64 * 1024;
/** The unanswered pings a socket keeps: an older one's pong is ignored. */
const MAX_PINGS = 30;

export type RoomSocketContext = {
  rooms: Rooms;
  /** Whether a code is a stored room that closed for good. */
  closedRoom: (code: string) => boolean;
  arenas: readonly RoomArena[];
  /** A new room's battle params. */
  defaultParams: BattleParams;
  resultMs: number;
  pauseCountdownMs: number;
  /** The open room's questionnaire invite (room params `open`, P's D23). */
  questionnaireAfter: number;
  /** The open room's start delay (room params `open`, P's D15, D33). */
  startDelayMs: number;
  timers: Timers;
  pingMs: number;
  /** A socket with no pong for this long is dropped (D36). */
  pingTimeoutMs: number;
};

export function attachRoomSockets(context: RoomSocketContext) {
  const wss = new WebSocketServer({
    noServer: true,
    // The limit holds for a message decompressed too.
    maxPayload: MAX_MESSAGE_BYTES,
    perMessageDeflate: true,
  });
  const channels = new Map<RoomHost, RoomChannel>();

  const channelOf = (host: RoomHost) => {
    let channel = channels.get(host);
    if (channel === undefined) {
      channel = new RoomChannel(host, context);
      channels.set(host, channel);
      host.onClose(() => channels.delete(host));
    }
    return channel;
  };

  wss.on("connection", (socket, req) => {
    // A broken frame or one too long closes the socket; without a listener
    // the error would take the server down.
    socket.on("error", () => {});
    const query = new URL(req.url ?? "", "http://localhost").searchParams;
    const code = query.get("code") ?? "";
    const host = context.rooms.find(code);
    if (host === undefined) {
      const reason = context.closedRoom(code) ? "roomClosed" : "unknownRoom";
      socket.close(ROOM_CLOSE.noRoom, reason);
      return;
    }
    const token = query.get("token");
    const player = token === null ? null : host.playerOf(hashToken(token));
    if (player === null) {
      socket.close(ROOM_CLOSE.unauthorized, "unauthorized");
      return;
    }
    if (host.removed(player)) {
      socket.close(ROOM_CLOSE.removed, "removed");
      return;
    }
    channelOf(host).add(socket, player);
  });

  return {
    upgrade: (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      wss.handleUpgrade(req, socket, head, (ws) =>
        wss.emit("connection", ws, req),
      );
    },
    close: () => {
      for (const channel of channels.values()) channel.stop();
      for (const client of wss.clients) client.terminate();
      wss.close();
    },
  };
}

type Connection = {
  player: number;
  /** The battle on this socket's screen, or null on the room's. */
  shown: RoomBattle | null;
  /** When each unanswered ping was sent, by its number, oldest first. */
  pings: Map<number, number>;
  /** The timer that drops the socket, restarted by each pong. */
  deadline: unknown;
};

/** One room's sockets. */
class RoomChannel {
  private readonly sockets = new Map<WebSocket, Connection>();
  /** The battles whose frames and holds go out already. */
  private readonly wired = new WeakSet<RoomBattle>();
  private readonly host: RoomHost;
  private readonly context: RoomSocketContext;
  private pingTimer: unknown = null;
  private nextPing = 1;
  /** An RTT shown in the room's state changed since it last went out. */
  private rttMoved = false;

  constructor(host: RoomHost, context: RoomSocketContext) {
    this.host = host;
    this.context = context;
    host.onChange(() => this.changed());
    host.onResult((result, trainee) => {
      this.broadcast(
        {
          type: "roomResult",
          ...result,
          remainingMs: trainee === null ? host.resultRemaining() : null,
        },
        (c) => trainee === null || c.player === trainee,
      );
    });
    host.onClose(() => {
      this.stop();
      for (const socket of this.sockets.keys()) {
        socket.close(ROOM_CLOSE.noRoom, "roomClosed");
      }
      this.sockets.clear();
    });
  }

  /** A socket of a player of the room (V-3). */
  add(socket: WebSocket, player: number): void {
    if (!this.has(player)) this.host.connect(player);
    const connection: Connection = {
      player,
      shown: null,
      pings: new Map(),
      deadline: null,
    };
    this.sockets.set(socket, connection);
    this.expect(socket, connection);
    const { arenas, defaultParams, resultMs, pauseCountdownMs } = this.context;
    send(socket, {
      type: "roomWelcome",
      protocol: PROTOCOL_VERSION,
      playerId: player,
      arenas: [...arenas],
      presets: [...ROOM_PRESETS],
      defaultParams,
      resultMs,
      pauseCountdownMs,
      questionnaireAfter:
        this.host.model.open === true ? this.context.questionnaireAfter : null,
      startDelayMs:
        this.host.model.open === true ? this.context.startDelayMs : null,
      room: this.host.view(),
    });
    this.sync(socket, connection);
    const last = this.host.lastResult;
    if (last !== null) {
      // P's D29: the true time left while the room shows it.
      const remainingMs = this.host.resultRemaining();
      send(socket, { type: "roomResult", ...last, remainingMs });
    }
    const training = this.host.trainingResult(player);
    if (training !== null)
      send(socket, { type: "roomResult", ...training, remainingMs: null });
    socket.on("message", (data) => this.received(socket, data.toString()));
    socket.on("close", () => this.remove(socket));
    this.ping(socket, connection, this.nextPing++);
    if (this.pingTimer === null) this.schedulePing();
  }

  /** Stops the pings: the room closed or the server is stopping. */
  stop(): void {
    for (const connection of this.sockets.values()) this.forget(connection);
    if (this.pingTimer !== null) {
      this.context.timers.clearTimeout(this.pingTimer);
    }
    this.pingTimer = null;
  }

  private remove(socket: WebSocket): void {
    const connection = this.sockets.get(socket);
    if (connection === undefined) return;
    this.forget(connection);
    this.sockets.delete(socket);
    if (this.sockets.size === 0) this.stop();
    if (!this.has(connection.player)) this.host.disconnect(connection.player);
  }

  private has(player: number): boolean {
    for (const c of this.sockets.values()) if (c.player === player) return true;
    return false;
  }

  private received(socket: WebSocket, raw: string): void {
    const connection = this.sockets.get(socket);
    if (connection === undefined) return;
    const message = parseRoomClientMessage(raw);
    if (message === null) {
      send(socket, {
        type: "reject",
        ref: refOf(raw),
        reason: "invalidMessage",
      });
      return;
    }
    this.handle(socket, connection.player, message);
  }

  private handle(
    socket: WebSocket,
    player: number,
    message: RoomClientMessage,
  ): void {
    const { host } = this;
    switch (message.type) {
      case "roomCommand": {
        const reason = host.command(player, message.command);
        send(
          socket,
          reason === null
            ? { type: "ack", ref: message.ref, tick: 0 }
            : { type: "reject", ref: message.ref, reason },
        );
        return;
      }
      case "roomBattleInput":
      case "roomBattlePause": {
        const reason =
          message.type === "roomBattleInput"
            ? host.battleInput(player, message.battle, message.command)
            : host.battlePause(player, message.battle);
        const tick = this.sockets.get(socket)?.shown?.state.tick ?? 0;
        send(
          socket,
          reason === null
            ? { type: "ack", ref: message.ref, tick }
            : { type: "reject", ref: message.ref, reason },
        );
        return;
      }
      case "pong":
        this.pong(socket, message.n);
        return;
    }
  }

  private schedulePing(): void {
    this.pingTimer = this.context.timers.setTimeout(() => {
      if (this.rttMoved) this.sendState();
      const n = this.nextPing++;
      for (const [socket, connection] of this.sockets) {
        this.ping(socket, connection, n);
      }
      this.schedulePing();
    }, this.context.pingMs);
  }

  private ping(socket: WebSocket, connection: Connection, n: number): void {
    connection.pings.set(n, this.context.timers.now());
    if (connection.pings.size > MAX_PINGS) {
      connection.pings.delete(connection.pings.keys().next().value!);
    }
    send(socket, { type: "ping", n });
  }

  private pong(socket: WebSocket, n: number): void {
    const connection = this.sockets.get(socket);
    const sentAt = connection?.pings.get(n);
    if (connection === undefined || sentAt === undefined) return;
    connection.pings.delete(n);
    this.expect(socket, connection);
    this.host.rtt(connection.player, this.context.timers.now() - sentAt);
    this.rttMoved = true;
  }

  /** D36: (re)starts the wait for the socket's next pong. */
  private expect(socket: WebSocket, connection: Connection): void {
    this.forget(connection);
    connection.deadline = this.context.timers.setTimeout(() => {
      connection.deadline = null;
      // The peer is gone: no closing handshake to wait for.
      this.remove(socket);
      socket.terminate();
    }, this.context.pingTimeoutMs);
  }

  private forget(connection: Connection): void {
    if (connection.deadline !== null) {
      this.context.timers.clearTimeout(connection.deadline);
    }
    connection.deadline = null;
  }

  private sendState(): void {
    this.rttMoved = false;
    this.broadcast({ type: "roomState", room: this.host.view() });
  }

  private changed(): void {
    // P's D22: a removed player's sockets close; the last one disconnects them.
    for (const [socket, connection] of [...this.sockets]) {
      if (!this.host.removed(connection.player)) continue;
      this.remove(socket);
      socket.close(ROOM_CLOSE.removed, "removed");
    }
    this.sendState();
    for (const [socket, connection] of this.sockets) {
      this.sync(socket, connection);
    }
  }

  /** Opens on the socket the battle its player should see now (D21, T-1). */
  private sync(socket: WebSocket, connection: Connection): void {
    let target =
      this.host.trainingOf(connection.player) ?? this.host.battle ?? null;
    // P's D29: during a result, a socket that was not showing it lands in the
    // room, unless its player fought in it (a reconnection).
    if (
      target !== null &&
      target === this.host.battle &&
      this.host.phase === "result" &&
      connection.shown !== target &&
      target.participantOf(connection.player) === null
    ) {
      target = null;
    }
    if (target === connection.shown) return;
    connection.shown = target;
    if (target === null) return;
    this.wire(target);
    send(socket, target.screen());
    const hold = target.hold();
    if (hold.state !== null) send(socket, { type: "roomHold", ...hold });
  }

  /** Sends a battle's frames and holds to the sockets that show it. */
  private wire(battle: RoomBattle): void {
    if (this.wired.has(battle)) return;
    this.wired.add(battle);
    const shows = (c: Connection) => c.shown === battle;
    battle.onFrame((frame) => {
      this.broadcast(
        {
          type: "battleFrame",
          battleId: frame.battle,
          delta: frame.delta,
          events: frame.events,
        },
        shows,
      );
    });
    battle.onHold((hold) => {
      this.broadcast({ type: "roomHold", ...hold }, shows);
    });
  }

  /** Serializes once and sends to every socket `to` takes. */
  private broadcast(
    message: RoomServerMessage,
    to: (connection: Connection) => boolean = () => true,
  ): void {
    let json: string | null = null;
    for (const [socket, connection] of this.sockets) {
      if (socket.readyState !== WebSocket.OPEN || !to(connection)) continue;
      json ??= JSON.stringify(message);
      socket.send(json);
    }
  }
}

/** The ref of a message that failed validation, or -1 when there is none. */
function refOf(raw: string): number {
  try {
    const ref = (JSON.parse(raw) as { ref?: unknown }).ref;
    return typeof ref === "number" && Number.isSafeInteger(ref) ? ref : -1;
  } catch {
    return -1;
  }
}

function send(socket: WebSocket, message: RoomServerMessage): void {
  if (socket.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify(message));
}
