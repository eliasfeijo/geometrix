// The room's state as the page holds it (M2 combat mode plan section 7), and
// what drives it: the welcome, the room on every change, the battle or the
// training on screen with its frames and hold, and the results; and the
// requests, whose refusals become notices.

import { signal } from "@preact/signals";
import type {
  BattleInputCommand,
  RoomBattleOpenMessage,
  RoomCommand,
  RoomPauseState,
  RoomResultMessage,
  RoomSeat,
  RoomView,
  RoomWelcomeMessage,
} from "@geometrix/protocol";
import { framed, openedFrames, type FramedScreen } from "../battle/frames.ts";
import type { MotionMode } from "../battle/motion.ts";
import type { ConnectionStatus } from "../connection.ts";
import { NOTICE_MS, type Notice } from "../store.ts";
import type { RoomAck, RoomConnection, RoomMessage } from "./connection.ts";
import { EMPTY_QUESTIONNAIRE, type Questionnaire } from "./answers.ts";
import { EMPTY_TALLY, tallied, type Tally } from "./breakdown.ts";
import { roomRejectText } from "./texts.ts";

/** What the welcome says once. */
export type RoomInfo = Pick<
  RoomWelcomeMessage,
  | "playerId"
  | "arenas"
  | "presets"
  | "defaultParams"
  | "resultMs"
  | "pauseCountdownMs"
  | "questionnaireAfter"
  | "startDelayMs"
>;

export type RoomScreen = FramedScreen & {
  battle: number;
  training: boolean;
  arenaName: string;
  seats: RoomSeat[];
  /** Who hit whom since the start; null on a screen opened after it (D49). */
  tally: Tally | null;
};

/** The pause of the battle on screen; `endsAt` null while paused. */
export type RoomScreenHold = {
  state: RoomPauseState;
  endsAt: number | null;
  /** The player who paused. */
  by: number;
};

export type RoomResultSeen = Omit<RoomResultMessage, "type"> & {
  /** When it arrived (performance.now(), ms). */
  at: number;
};

export function openedRoomScreen(
  message: RoomBattleOpenMessage,
  now: number,
): RoomScreen {
  return {
    ...openedFrames(message, now),
    battle: message.battle,
    training: message.training,
    arenaName: message.arenaName,
    seats: message.seats,
    tally: message.view.tick === 0 ? EMPTY_TALLY : null,
  };
}

/**
 * The screen after the room changed: gone when the room has neither one's
 * training nor a battle behind it (F3's note).
 */
export function screenAfter(
  screen: RoomScreen | null,
  room: RoomView,
  player: number,
): RoomScreen | null {
  if (screen === null) return null;
  const there = screen.training
    ? room.training.includes(player)
    : room.battle !== null;
  return there ? screen : null;
}

/**
 * Whether the screen is a battle the player takes part in, or their training
 * (D44): it takes them from the session screen.
 */
export function playsIn(screen: RoomScreen | null, player: number): boolean {
  if (screen === null) return false;
  return screen.training || screen.seats.some((s) => s.player === player);
}

/** The participant a player plays on the screen, while it is in the arena. */
export function playedSeat(screen: RoomScreen, player: number): number | null {
  if (screen.current.ended !== null) return null;
  const id = screen.seats.find((s) => s.player === player)?.participant;
  if (id === undefined) return null;
  return screen.current.participants.some((p) => p.id === id) ? id : null;
}

/** When the room's own start comes, on the page's clock (P's D15). */
function startAt(room: RoomView, now: number): number | null {
  return room.autoStartMs === null ? null : now + room.autoStartMs;
}

/** How much of a new round trip goes into the average (per mille). */
const RTT_WEIGHT_PERMILLE = 200;

export class RoomStore {
  readonly status = signal<ConnectionStatus>("connecting");
  readonly info = signal<RoomInfo | null>(null);
  readonly room = signal<RoomView | null>(null);
  readonly screen = signal<RoomScreen | null>(null);
  readonly hold = signal<RoomScreenHold | null>(null);
  /** The last scored battle's result, and the last training's. */
  readonly result = signal<RoomResultSeen | null>(null);
  readonly trainingResult = signal<RoomResultSeen | null>(null);
  readonly notices = signal<Notice[]>([]);
  readonly motion = signal<MotionMode>("tick");
  /** The last params file the admin imported here (plan 7.3, note 7). */
  readonly imported = signal<string | null>(null);
  readonly questionnaire = signal<Questionnaire>(EMPTY_QUESTIONNAIRE);
  /** The open room's own start (P's D15), on this page's clock; or null. */
  readonly autoStartAt = signal<number | null>(null);
  /**
   * The battle inputs' round trip, smoothed (ms): how far the predict motion
   * option lets one's creep run ahead. 0 until one comes back.
   */
  inputRttMs = 0;
  private nextNotice = 1;

  receive(message: RoomMessage, now: number): void {
    switch (message.type) {
      case "roomWelcome": {
        const { playerId, arenas, presets, defaultParams } = message;
        const { resultMs, pauseCountdownMs, questionnaireAfter } = message;
        const { startDelayMs } = message;
        this.info.value = {
          playerId,
          arenas,
          presets,
          defaultParams,
          resultMs,
          pauseCountdownMs,
          questionnaireAfter,
          startDelayMs,
        };
        // A new socket: its opening follows when there is one.
        this.screen.value = null;
        this.hold.value = null;
        this.room.value = message.room;
        this.autoStartAt.value = startAt(message.room, now);
        return;
      }
      case "roomState": {
        this.room.value = message.room;
        this.autoStartAt.value = startAt(message.room, now);
        const info = this.info.value;
        if (info === null) return;
        const screen = screenAfter(
          this.screen.value,
          message.room,
          info.playerId,
        );
        if (screen === null) this.hold.value = null;
        this.screen.value = screen;
        return;
      }
      case "roomBattleOpen":
        this.screen.value = openedRoomScreen(message, now);
        this.hold.value = null;
        // A new training starts with no result of the last one.
        if (message.training) this.trainingResult.value = null;
        return;
      case "battleFrame": {
        const screen = this.screen.value;
        if (screen === null || screen.battle !== message.battleId) return;
        this.screen.value = {
          ...framed(screen, message, now),
          tally:
            screen.tally === null
              ? null
              : tallied(screen.tally, message.events),
        };
        return;
      }
      case "roomHold":
        if (this.screen.value?.battle !== message.battle) return;
        this.hold.value =
          message.state === null || message.by === null
            ? null
            : {
                state: message.state,
                endsAt:
                  message.remainingMs === null
                    ? null
                    : now + message.remainingMs,
                by: message.by,
              };
        return;
      case "roomResult": {
        const { battle, training, summary, remainingMs } = message;
        const seen = { battle, training, summary, remainingMs, at: now };
        if (training) this.trainingResult.value = seen;
        else this.result.value = seen;
        return;
      }
    }
  }

  /**
   * D50: out of a room battle's result before its time is up, for this page
   * alone; the next battle opens as any other.
   */
  leaveResult(): void {
    const screen = this.screen.value;
    if (screen === null || screen.training || screen.current.ended === null) {
      return;
    }
    this.screen.value = null;
    this.hold.value = null;
  }

  /** A hold that ends while the socket is down sends nothing. */
  dropped(): void {
    this.hold.value = null;
  }

  setStatus(status: ConnectionStatus): void {
    this.status.value = status;
    if (status !== "open") this.dropped();
  }

  notify(text: string, now: number): void {
    const fresh = this.notices.value.filter((n) => now - n.at < NOTICE_MS);
    this.notices.value = [...fresh, { id: this.nextNotice++, text, at: now }];
  }

  dismiss(id: number): void {
    this.notices.value = this.notices.value.filter((n) => n.id !== id);
  }
}

/** The part of the connection the requests use; tests pass a fake. */
export type RoomLink = Pick<
  RoomConnection,
  "command" | "battleInput" | "battlePause"
>;

/** The room's requests: what the screens' buttons and keys send. */
export class RoomControl {
  private readonly store: RoomStore;
  private readonly link: RoomLink;
  private readonly now: () => number;

  constructor(store: RoomStore, link: RoomLink, now: () => number) {
    this.store = store;
    this.link = link;
    this.now = now;
  }

  /** A command; a refusal shows up as a notice. True when taken. */
  async send(command: RoomCommand): Promise<boolean> {
    return this.told(await this.link.command(command));
  }

  /** A command whose refusal the caller shows itself, or null when taken. */
  async refusal(command: RoomCommand): Promise<string | null> {
    const result = await this.link.command(command);
    return result.ok ? null : roomRejectText(result.reason);
  }

  /** P on the battle screen (B-6). */
  pause(): void {
    const screen = this.store.screen.value;
    if (screen === null) return;
    void this.link.battlePause(screen.battle).then((r) => this.told(r));
  }

  /** A keyboard command for one's participant; a refusal is not worth a notice. */
  input(command: BattleInputCommand): void {
    const screen = this.store.screen.value;
    if (screen === null) return;
    const sent = this.now();
    void this.link.battleInput(screen.battle, command).then((result) => {
      if (!result.ok) return;
      const { store } = this;
      const rtt = this.now() - sent;
      store.inputRttMs =
        store.inputRttMs === 0
          ? rtt
          : store.inputRttMs +
            ((rtt - store.inputRttMs) * RTT_WEIGHT_PERMILLE) / 1000;
    });
  }

  private told(result: RoomAck): boolean {
    if (result.ok) return true;
    if (result.reason !== "disconnected") {
      this.store.notify(roomRejectText(result.reason), this.now());
    }
    return false;
  }
}
