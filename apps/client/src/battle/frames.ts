// A battle screen as its opening and frames build it (junction plan section
// 8; combat mode plan section 7.4): the view and the one before it for the
// glide, the events, the signals of the attack and the end. The world's screen
// and the room's share it.

import type {
  Arena,
  BattleEvent,
  BattleParams,
  BattleView,
} from "@geometrix/battle";
import type { BattleFrameMessage } from "@geometrix/protocol";
import { applyBattleDelta } from "@geometrix/protocol/stream";
import { effectsOf, liveEffects, type Effect } from "./effects.ts";

export type EndedEvent = Extract<BattleEvent, { type: "ended" }>;

/** The screen keeps the last events of a battle. */
export const MAX_BATTLE_EVENTS = 400;

export type FramedScreen = {
  arena: Arena;
  params: BattleParams;
  /** The view before `current`, or null right after the opening. */
  previous: BattleView | null;
  current: BattleView;
  /** When `current` arrived (performance.now(), ms). */
  at: number;
  /** The battle's events since the screen opened, oldest first. */
  events: BattleEvent[];
  /** The signals of the attack still on the screen. */
  effects: Effect[];
  /** The battle's end, once its last frame came. */
  ended: EndedEvent | null;
};

/** What an opening starts: nothing but the view now. */
export function openedFrames(
  opening: { arena: Arena; params: BattleParams; view: BattleView },
  now: number,
): FramedScreen {
  return {
    arena: opening.arena,
    params: opening.params,
    previous: null,
    current: opening.view,
    at: now,
    events: [],
    effects: [],
    ended: null,
  };
}

/** The screen after one of its battle's frames. */
export function framed<S extends FramedScreen>(
  screen: S,
  message: BattleFrameMessage,
  now: number,
): S {
  const current = applyBattleDelta(screen.current, message.delta);
  const cells = new Map(screen.current.participants.map((p) => [p.id, p.cell]));
  const signals = effectsOf(message.events, now, screen.params, cells);
  const ended =
    message.events.find((e): e is EndedEvent => e.type === "ended") ??
    screen.ended;
  return {
    ...screen,
    previous: screen.current,
    current,
    at: now,
    events:
      message.events.length === 0
        ? screen.events
        : [...screen.events, ...message.events].slice(-MAX_BATTLE_EVENTS),
    effects:
      signals.length === 0
        ? screen.effects
        : [...liveEffects(screen.effects, now), ...signals],
    ended,
  };
}
