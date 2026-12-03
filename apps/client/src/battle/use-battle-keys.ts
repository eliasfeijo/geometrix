// The keyboard, the movement drawing and the P key of a battle screen on the
// server's frames, the world's and the room's (junction spec D11, D19; combat
// mode plan P15): the keys become the commands of the participant one plays,
// and each frame feeds the motion options.

import type {
  Arena,
  BattleParams,
  BattleView,
  ViewParticipant,
} from "@geometrix/battle";
import type { BattleInputCommand } from "@geometrix/protocol";
import { useEffect, useRef } from "preact/hooks";
import { KeyboardInput, keyCommands, type KeyLike } from "./input.ts";
import { Predictor, StepGlides, stepTicks, type MotionMode } from "./motion.ts";

/**
 * Where the keys stay with the page's own controls: a text or number field,
 * a select, a text area. Anywhere else the battle has the keyboard.
 */
export function isFormField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.closest("input, select, textarea") !== null;
}

/**
 * Whether a battle's hold stops the predict motion too (R spec D6, D28): the
 * pausing countdown still runs, so it does not.
 */
export function predictionPaused(held: { state: string } | undefined): boolean {
  return held !== undefined && held.state !== "pausing";
}

export type BattleKeysOptions = {
  /** Which battle is on the screen: another one starts from nothing held. */
  battle: string | number | null;
  screen: {
    current: BattleView;
    /** When `current` arrived (performance.now(), ms). */
    at: number;
    arena: Arena;
    params: BattleParams;
  } | null;
  /** The participant one plays, or null. */
  played: number | null;
  motion(): MotionMode;
  /** The hold of the battle shown, if any. */
  held(): { state: string } | undefined;
  /** The battle inputs' round trip (ms), for the predict option. */
  rttMs(): number;
  send(command: BattleInputCommand): void;
  /** P, from who plays a participant. */
  pause(): void;
  /** Esc, when it leaves the screen. */
  escape?(): void;
};

export function useBattleKeys(options: BattleKeysOptions) {
  const { battle, screen, played } = options;
  const input = useRef(new KeyboardInput());
  const stepGlides = useRef(new StepGlides());
  const predictor = useRef(new Predictor());
  const live = useRef(options);
  live.current = options;

  // Another movement drawing starts its own glides (D19).
  const motion = options.motion();
  useEffect(() => {
    stepGlides.current.reset();
    predictor.current.reset();
  }, [motion]);

  // A held battle stands still (R spec D6, D28): nothing to predict. The
  // pausing countdown still runs, so only the held states reset it.
  const heldNow = options.held();
  useEffect(() => {
    if (predictionPaused(heldNow)) predictor.current.reset();
  }, [heldNow]);

  // A new battle on the screen starts from nothing held.
  useEffect(() => {
    input.current = new KeyboardInput();
    stepGlides.current.reset();
    predictor.current.reset();
  }, [battle]);

  const tickMs =
    screen === null ? 50 : 1000 / screen.params.tick.ticksPerSecond;
  const stepMsOf = (p: ViewParticipant) =>
    screen === null ? tickMs : stepTicks(screen.params, p) * tickMs;

  // Each frame feeds the motion options (the lab does the same).
  useEffect(() => {
    if (screen === null) return;
    const { current, at, arena } = screen;
    stepGlides.current.frame(arena.width, current, at, stepMsOf);
    const you = current.participants.find((p) => p.id === played);
    if (options.motion() === "predict" && you !== undefined) {
      const lead = Math.ceil((options.rttMs() + 2 * tickMs) / stepMsOf(you));
      predictor.current.frame(
        arena.width,
        current,
        you.id,
        at,
        stepMsOf(you),
        lead,
      );
    }
  }, [screen?.at]);

  // Whoever plays starts still (D12): what is held goes again when the
  // participant comes to this player, and again once it is under human
  // control, since inputs on the world clock are dropped (F4).
  const controller =
    screen?.current.participants.find((p) => p.id === played)?.controller ??
    null;
  useEffect(() => {
    if (played === null) {
      predictor.current.reset();
      return;
    }
    for (const command of input.current.retarget(played)) {
      live.current.send(command);
    }
  }, [played, controller]);

  const onKey = (event: KeyboardEvent, down: boolean) => {
    if (isFormField(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const now = live.current;
    if (down && event.code === "Escape" && now.escape !== undefined) {
      event.preventDefault();
      if (!event.repeat) now.escape();
      return;
    }
    const id = now.played;
    const key: KeyLike = event;
    // P pauses and resumes, for who plays a participant (R spec D28, BP-3).
    if (down && event.code === "KeyP") {
      event.preventDefault();
      if (!event.repeat && id !== null) now.pause();
      return;
    }
    const result = down
      ? input.current.down(key, id)
      : input.current.up(key, id);
    // Tab, 0 and R are the lab's: nothing to do here. The double tap's dodge
    // is a battle input too (kits spec U-1, U-4).
    if (result.handled) event.preventDefault();
    for (const command of keyCommands(result)) now.send(command);
    holdPrediction();
  };

  /** The predict option follows the direction held (D19). */
  const holdPrediction = () => {
    const now = live.current;
    const s = now.screen;
    const you = s?.current.participants.find((p) => p.id === now.played);
    // A held battle stands still: nothing to predict.
    if (
      now.motion() !== "predict" ||
      you === undefined ||
      s === null ||
      predictionPaused(now.held())
    ) {
      predictor.current.reset();
      return;
    }
    const tick = 1000 / s.params.tick.ticksPerSecond;
    predictor.current.hold(
      input.current.moving,
      performance.now(),
      s.arena.width,
      you.cell,
      now.rttMs() + 2 * tick,
    );
  };

  const keyHandler = useRef(onKey);
  keyHandler.current = onKey;
  useEffect(() => {
    const down = (e: KeyboardEvent) => keyHandler.current(e, true);
    const up = (e: KeyboardEvent) => keyHandler.current(e, false);
    const blur = () => {
      const now = live.current;
      for (const c of input.current.releaseAll(now.played)) now.send(c);
      // Losing the keyboard also lets go of the predict option (the lab's
      // blur does the same): the creep must not run on without its keys.
      const s = now.screen;
      const tick = s === null ? 50 : 1000 / s.params.tick.ticksPerSecond;
      predictor.current.hold(
        null,
        performance.now(),
        0,
        -1,
        now.rttMs() + 2 * tick,
      );
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      blur();
    };
  }, []);

  return {
    stepGlides: stepGlides.current,
    predictor: predictor.current,
    tickMs,
  };
}
