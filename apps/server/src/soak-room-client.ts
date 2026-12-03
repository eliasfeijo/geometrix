// A headless client of a room's socket for npm run soak:room: it answers
// every ping (a socket silent for the ping timeout is dropped, D36), sends
// commands and inputs, keeps the room's state and counts the bytes it gets
// while a battle is on its screen: the messages' JSON, and what came on the
// wire, compressed (D38).

import type {
  BattleInputCommand,
  RoomCommand,
  RoomResultMessage,
  RoomServerMessage,
  RoomView,
} from "@geometrix/protocol";
import type { Socket } from "node:net";
import { WebSocket } from "ws";

/** The bytes of one battle on this socket's screen. */
export type BattleTally = {
  battle: number;
  openedAt: number;
  frames: number;
  frameBytes: number;
  stateBytes: number;
  /** Frame bytes by whole second since the opening. */
  seconds: number[];
  /** The TCP bytes the socket had read when the battle opened. */
  wireFrom: number;
};

export type ClosedTally = BattleTally & {
  endedAt: number;
  /** Everything read from the wire during the battle, framing included. */
  wireBytes: number;
};

export type SoakRoomClientOptions = {
  base: string;
  code: string;
  token: string;
  now?: () => number;
};

export class SoakRoomClient {
  playerId = 0;
  room: RoomView | null = null;
  /** The participant this socket's player plays on the screen, or null. */
  participant: number | null = null;
  /** The tallies of the battles that ended, until taken. */
  readonly tallies: ClosedTally[] = [];
  readonly results: RoomResultMessage[] = [];
  readonly rejects: string[] = [];
  /** The server closed the socket. */
  dropped: string | null = null;
  /** The extensions the server agreed to. */
  extensions = "";
  private tally: BattleTally | null = null;
  private readonly socket: WebSocket;
  private readonly now: () => number;
  private ref = 0;
  private closing = false;
  private readonly pending = new Map<number, (reason: string | null) => void>();
  private waiters: (() => void)[] = [];

  constructor(options: SoakRoomClientOptions) {
    this.now = options.now ?? (() => performance.now());
    this.socket = new WebSocket(
      `${options.base}/ws/room?code=${options.code}&token=${options.token}`,
    );
    this.socket.on("message", (data) => this.received(data.toString()));
    this.socket.on("open", () => (this.extensions = this.socket.extensions));
    this.socket.on("error", () => {});
    this.socket.on("close", (code, reason) => {
      if (!this.closing) this.dropped = `${code} ${reason.toString()}`;
      for (const resolve of this.pending.values()) resolve("disconnected");
      this.pending.clear();
      this.wake();
    });
  }

  /** Sends a command; resolves with the refusal, or null on an ack. */
  command(command: RoomCommand): Promise<string | null> {
    return this.request({ type: "roomCommand", command });
  }

  /** Sends an input for one's seat; refusals are kept in `rejects`. */
  input(battle: number, command: BattleInputCommand): void {
    void this.request({ type: "roomBattleInput", battle, command }).then(
      (reason) => {
        if (reason !== null) this.rejects.push(reason);
      },
    );
  }

  /** The battle on this socket's screen, or null once its result came. */
  get battle(): number | null {
    return this.tally?.battle ?? null;
  }

  /** Resolves once `ready` holds; rejects after `timeoutMs` or a drop. */
  async until(ready: () => boolean, what: string, timeoutMs = 30_000) {
    const deadline = this.now() + timeoutMs;
    while (!ready()) {
      if (this.dropped !== null) {
        throw new Error(`socket closed (${this.dropped}) waiting for ${what}`);
      }
      if (this.now() > deadline) throw new Error(`timed out waiting: ${what}`);
      await new Promise<void>((done) => {
        const timer = setTimeout(done, 1000);
        this.waiters.push(() => {
          clearTimeout(timer);
          done();
        });
      });
    }
  }

  /** The TCP bytes read so far: ws keeps its net.Socket in `_socket`. */
  private wire(): number {
    return (this.socket as unknown as { _socket: Socket })._socket.bytesRead;
  }

  close(): void {
    this.closing = true;
    this.socket.close();
  }

  private request(body: Record<string, unknown>): Promise<string | null> {
    if (this.socket.readyState !== WebSocket.OPEN) {
      return Promise.resolve("disconnected");
    }
    const ref = ++this.ref;
    return new Promise((resolve) => {
      this.pending.set(ref, resolve);
      this.socket.send(JSON.stringify({ ...body, ref }));
    });
  }

  private received(raw: string): void {
    const message = JSON.parse(raw) as RoomServerMessage;
    const bytes = Buffer.byteLength(raw);
    switch (message.type) {
      case "ping":
        this.socket.send(JSON.stringify({ type: "pong", n: message.n }));
        return;
      case "ack":
      case "reject": {
        const resolve = this.pending.get(message.ref);
        this.pending.delete(message.ref);
        resolve?.(message.type === "ack" ? null : message.reason);
        break;
      }
      case "roomWelcome":
        this.playerId = message.playerId;
        this.room = message.room;
        break;
      case "roomState":
        this.room = message.room;
        if (this.tally !== null) this.tally.stateBytes += bytes;
        break;
      case "roomBattleOpen": {
        this.participant =
          message.seats.find((s) => s.player === this.playerId)?.participant ??
          null;
        this.tally = {
          battle: message.battle,
          openedAt: this.now(),
          frames: 0,
          frameBytes: 0,
          stateBytes: 0,
          seconds: [],
          wireFrom: this.wire(),
        };
        break;
      }
      case "battleFrame": {
        const tally = this.tally;
        if (tally === null) break;
        const second = Math.floor((this.now() - tally.openedAt) / 1000);
        tally.frames++;
        tally.frameBytes += bytes;
        tally.seconds[second] = (tally.seconds[second] ?? 0) + bytes;
        return;
      }
      case "roomResult":
        this.results.push(message);
        if (this.tally?.battle === message.battle) {
          this.tallies.push({
            ...this.tally,
            endedAt: this.now(),
            wireBytes: this.wire() - this.tally.wireFrom,
          });
          this.tally = null;
          this.participant = null;
        }
        break;
    }
    this.wake();
  }

  private wake(): void {
    for (const waiter of this.waiters.splice(0)) waiter();
  }
}
