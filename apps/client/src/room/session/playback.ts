// A replay on the page's clock (M2 combat mode spec S-2, S-3; plan sections
// 7.6 and 7.7): playing at a speed, one animation frame at a time, and
// seeking, which a page too slow for it spreads over frames (a seek back
// replays from the start). It keeps what the arena draws: the view and the
// one before it, and the signals of the attack.

import type { BattleLog, BattleParams, BattleView } from "@geometrix/battle";
import { effectsOf, liveEffects, type Effect } from "../../battle/effects.ts";
import { BattleReplay } from "./replay.ts";

/** Real time a frame spends on a seek, ms. */
export const SEEK_BUDGET_MS = 12;

/** A frame that came late (a hidden tab) plays no more than this, ms. */
const MAX_FRAME_MS = 250;

export type PlaybackScreen = {
  previous: BattleView | null;
  current: BattleView;
  /** When `current` was reached (the page's ms). */
  at: number;
  effects: Effect[];
};

export class Playback {
  readonly replay: BattleReplay;
  readonly params: BattleParams;
  screen: PlaybackScreen;
  playing = false;
  speed: number;
  /** The tick being sought, or null. */
  target: number | null = null;
  private carry = 0;
  private last: number | null = null;
  private readonly clock: () => number;

  constructor(
    log: BattleLog,
    speed: number,
    clock: () => number = () => performance.now(),
  ) {
    this.replay = new BattleReplay(log);
    this.params = log.params;
    this.speed = speed;
    this.clock = clock;
    this.screen = this.still(clock());
  }

  get ticks(): number {
    return this.replay.log.ticks;
  }

  /** The tick shown, or the one being sought. */
  get tick(): number {
    return this.target ?? this.replay.tick;
  }

  get ended(): boolean {
    return this.target === null && this.replay.done;
  }

  /** Plays from here, or from the start once at the end. */
  play(): void {
    if (this.ended) this.seek(0);
    this.playing = true;
  }

  pause(): void {
    this.playing = false;
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.carry = 0;
  }

  seek(tick: number): void {
    const target = Math.max(0, Math.min(Math.round(tick), this.ticks));
    if (target < this.replay.tick) this.replay.restart();
    this.target = target;
    this.carry = 0;
    this.arrive(this.clock());
  }

  /** One animation frame at `now`; true when something changed. */
  frame(now: number): boolean {
    const elapsed =
      this.last === null ? 0 : Math.min(now - this.last, MAX_FRAME_MS);
    this.last = now;
    if (this.target !== null) {
      this.arrive(now);
      return true;
    }
    if (!this.playing) return false;
    const tps = this.params.tick.ticksPerSecond;
    const due = this.carry + (elapsed * tps * this.speed) / 1000;
    const whole = Math.floor(due);
    this.carry = due - whole;
    if (whole === 0) return false;
    this.advance(whole, now);
    if (this.replay.done) this.playing = false;
    return true;
  }

  private still(now: number): PlaybackScreen {
    return {
      previous: null,
      current: this.replay.view(),
      at: now,
      effects: [],
    };
  }

  private arrive(now: number): void {
    const target = this.target!;
    const deadline = this.clock() + SEEK_BUDGET_MS;
    const there = this.replay.runTo(target, () => this.clock() < deadline);
    if (!there) return;
    this.target = null;
    this.screen = this.still(now);
    if (this.replay.done) this.playing = false;
  }

  private advance(ticks: number, now: number): void {
    const effects = liveEffects(this.screen.effects, now);
    let previous = this.screen.current;
    let stepped = 0;
    for (let i = 0; i < ticks && !this.replay.done; i++) {
      // The view before the last step, which the arena glides from.
      if (i === ticks - 1 && ticks > 1) previous = this.replay.view();
      const cells = this.replay.cells();
      const events = this.replay.step();
      effects.push(...effectsOf(events, now, this.params, cells));
      stepped++;
    }
    if (stepped === 0) return;
    this.screen = { previous, current: this.replay.view(), at: now, effects };
  }
}
