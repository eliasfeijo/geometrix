// The room's socket (M2 combat mode spec V-3, D27; plan sections 6 and 7,
// P8, P10): the welcome, then the whole room on every change, the battle on
// screen with its frames and holds, and a ping answered at once, which is how
// the server measures this player's RTT. Commands, inputs and P go out with a
// ref and come back as ack or reject. A dropped socket reconnects with the same
// token (backoff) and gets a new welcome; a refused token, a room that is not
// there or has closed, and a server of another protocol are final.

import type {
  BattleFrameMessage,
  BattleInputCommand,
  RoomBattleOpenMessage,
  RoomClientMessage,
  RoomCommand,
  RoomHoldMessage,
  RoomRejectReason,
  RoomResultMessage,
  RoomServerMessage,
  RoomStateMessage,
  RoomWelcomeMessage,
} from "@geometrix/protocol";
import { PROTOCOL_VERSION, ROOM_CLOSE } from "@geometrix/protocol/stream";
import {
  RECONNECT_MAX_MS,
  RECONNECT_MIN_MS,
  type ConnectionStatus,
  type SocketHandle,
} from "../connection.ts";

export type RoomFatal =
  | "unauthorized"
  | "unknownRoom"
  | "roomClosed"
  /** The admin removed this player (P's D22). */
  | "removed"
  | "outdated";

export type RoomAck =
  | { ok: true; tick: number }
  | { ok: false; reason: RoomRejectReason | "disconnected" };

/** What the store takes: everything but pings and answers. */
export type RoomMessage =
  | RoomWelcomeMessage
  | RoomStateMessage
  | RoomBattleOpenMessage
  | BattleFrameMessage
  | RoomHoldMessage
  | RoomResultMessage;

export type RoomEvents = {
  message(message: RoomMessage): void;
  status(status: ConnectionStatus): void;
  fatal(reason: RoomFatal): void;
};

export type RoomSocketHandlers = {
  open(): void;
  message(data: string): void;
  close(code: number, reason: string): void;
};

export type RoomConnectionDeps = {
  openSocket(url: string, handlers: RoomSocketHandlers): SocketHandle;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

/** Why a close code is final, or null when the socket should come back. */
function fatalOf(code: number, reason: string): RoomFatal | null {
  if (code === ROOM_CLOSE.unauthorized) return "unauthorized";
  if (code === ROOM_CLOSE.removed) return "removed";
  if (code !== ROOM_CLOSE.noRoom) return null;
  return reason === "roomClosed" ? "roomClosed" : "unknownRoom";
}

export class RoomConnection {
  private readonly url: string;
  private readonly events: RoomEvents;
  private readonly deps: RoomConnectionDeps;
  private socket: SocketHandle | null = null;
  private isOpen = false;
  private stopped = false;
  private attempts = 0;
  private timer: unknown = null;
  private nextRef = 1;
  private readonly pending = new Map<number, (r: RoomAck) => void>();

  constructor(url: string, events: RoomEvents, deps: RoomConnectionDeps) {
    this.url = url;
    this.events = events;
    this.deps = deps;
    this.connect();
  }

  command(command: RoomCommand): Promise<RoomAck> {
    return this.request((ref) => ({ type: "roomCommand", ref, command }));
  }

  /** A battle input for one's seat, in the battle or the training (B-2). */
  battleInput(battle: number, command: BattleInputCommand): Promise<RoomAck> {
    return this.request((ref) => ({
      type: "roomBattleInput",
      ref,
      battle,
      command,
    }));
  }

  /** P: pause the battle on screen, or resume it (B-6). */
  battlePause(battle: number): Promise<RoomAck> {
    return this.request((ref) => ({ type: "roomBattlePause", ref, battle }));
  }

  close(): void {
    this.stopped = true;
    if (this.timer !== null) this.deps.clearTimeout(this.timer);
    this.timer = null;
    this.socket?.close();
    this.dropped();
    this.events.status("closed");
  }

  private request(
    message: (ref: number) => RoomClientMessage,
  ): Promise<RoomAck> {
    if (this.socket === null || !this.isOpen) {
      return Promise.resolve({ ok: false, reason: "disconnected" });
    }
    const ref = this.nextRef++;
    return new Promise((resolve) => {
      this.pending.set(ref, resolve);
      this.send(message(ref));
    });
  }

  private send(message: RoomClientMessage): void {
    this.socket?.send(JSON.stringify(message));
  }

  private connect(): void {
    this.timer = null;
    this.events.status(this.attempts === 0 ? "connecting" : "reconnecting");
    const socket = this.deps.openSocket(this.url, {
      open: () => {
        if (this.socket === socket) this.isOpen = true;
      },
      message: (data) => {
        if (this.socket === socket) this.received(data);
      },
      close: (code, reason) => {
        if (this.socket === socket) this.closed(code, reason);
      },
    });
    this.socket = socket;
  }

  private received(data: string): void {
    let message: RoomServerMessage;
    try {
      message = JSON.parse(data) as RoomServerMessage;
    } catch {
      return;
    }
    switch (message.type) {
      case "ping":
        this.send({ type: "pong", n: message.n });
        return;
      case "ack":
      case "reject": {
        const resolve = this.pending.get(message.ref);
        if (resolve === undefined) return;
        this.pending.delete(message.ref);
        resolve(
          message.type === "ack"
            ? { ok: true, tick: message.tick }
            : { ok: false, reason: message.reason },
        );
        return;
      }
      case "roomWelcome":
        if (message.protocol !== PROTOCOL_VERSION) {
          this.fail("outdated");
          return;
        }
        this.attempts = 0;
        this.events.status("open");
        this.events.message(message);
        return;
      default:
        this.events.message(message);
    }
  }

  private fail(reason: RoomFatal): void {
    this.stopped = true;
    this.socket?.close();
    this.dropped();
    this.events.status("closed");
    this.events.fatal(reason);
  }

  private closed(code: number, reason: string): void {
    this.dropped();
    if (this.stopped) return;
    const fatal = fatalOf(code, reason);
    if (fatal !== null) {
      this.fail(fatal);
      return;
    }
    const delay = Math.min(
      RECONNECT_MIN_MS * 2 ** this.attempts,
      RECONNECT_MAX_MS,
    );
    this.attempts++;
    this.events.status("reconnecting");
    this.timer = this.deps.setTimeout(() => this.connect(), delay);
  }

  /** Forgets the socket and fails the requests still waiting. */
  private dropped(): void {
    this.socket = null;
    this.isOpen = false;
    for (const resolve of this.pending.values()) {
      resolve({ ok: false, reason: "disconnected" });
    }
    this.pending.clear();
  }
}

export function browserRoomSocket(
  url: string,
  handlers: RoomSocketHandlers,
): SocketHandle {
  const ws = new WebSocket(url);
  ws.onopen = () => handlers.open();
  ws.onmessage = (event) => {
    if (typeof event.data === "string") handlers.message(event.data);
  };
  ws.onclose = (event) => handlers.close(event.code, event.reason);
  return { send: (data) => ws.send(data), close: () => ws.close() };
}

export const browserRoomDeps: RoomConnectionDeps = {
  openSocket: browserRoomSocket,
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (handle) => window.clearTimeout(handle as number),
};

/** The room's WebSocket URL on the page's own host. */
export function roomSocketUrl(
  location: Pick<Location, "protocol" | "host">,
  code: string,
  token: string,
): string {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  const query = new URLSearchParams({ code, token });
  return `${scheme}://${location.host}/ws/room?${query.toString()}`;
}
