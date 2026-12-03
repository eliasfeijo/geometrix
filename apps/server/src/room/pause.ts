// The humans' pause of a room's battle (M2 combat mode spec B-6, D16; plan
// section 4, P3): the world's holds.ts machine without the opening hold, for
// one battle, with its countdown from the room's params:
//
//   running ──P──> pausing ──(countdownMs)──> paused
//   paused ──P, or no seated human connected──> resuming ──(countdownMs)──> running
//
// A training's pause is instant (D42): P stops it at once, with no countdown to
// pause, and a P while it counts down to resume stops it again. Resuming counts
// down all the same, except while the battle's own countdown to its start is
// still to run (D46): that one is the resume's, so the battle goes on at once.
//
// The battle runs while pausing and stands still while paused or resuming:
// `hold` stops and restarts its clock, so time held is not owed. Who may
// press P is the battle's to check (battle.ts).

import type { RoomPauseState } from "@geometrix/protocol";
import type { Timers } from "../loop.ts";

export type PauseState = RoomPauseState;

export type PauseHooks = {
  /** The battle stops (true) or goes on (false). */
  hold(held: boolean): void;
  /** The state changed: tell the room (the hold message). */
  changed(): void;
  /** Whether the battle's own countdown to its start still has to run. */
  starting(): boolean;
};

export class RoomPause {
  private current: PauseState | null = null;
  /** The player who pressed P to pause, until the battle runs again. */
  private pauser: number | null = null;
  private timer: { handle: unknown; endsAt: number } | null = null;
  private readonly timers: Timers;
  private readonly countdownMs: number;
  private readonly hooks: PauseHooks;
  private readonly instant: boolean;

  constructor(
    timers: Timers,
    countdownMs: number,
    hooks: PauseHooks,
    instant = false,
  ) {
    this.timers = timers;
    this.countdownMs = countdownMs;
    this.hooks = hooks;
    this.instant = instant;
  }

  /** Null while the battle runs freely. */
  get state(): PauseState | null {
    return this.current;
  }

  /** Who paused it, or null while it runs freely. */
  get by(): number | null {
    return this.pauser;
  }

  /** Whether the battle stands still: paused, or counting down to resume. */
  get held(): boolean {
    return this.current === "paused" || this.current === "resuming";
  }

  /** The countdown left now, or null while paused or running (as battleHold). */
  get remainingMs(): number | null {
    if (this.timer === null) return null;
    return Math.max(0, Math.round(this.timer.endsAt - this.timers.now()));
  }

  /**
   * P (B-6): pauses a running battle or resumes a paused one, after the
   * countdown; refused while one counts down. An instant pause (D42) has no
   * countdown to pause, and takes a P during the resume's.
   */
  request(player: number): "countingDown" | null {
    if (this.current === "paused") {
      if (this.instant && this.hooks.starting()) this.go();
      else this.countdown("resuming");
    } else if (this.instant) {
      this.pauser = player;
      this.stand();
    } else if (this.current === null) {
      this.pauser = player;
      this.countdown("pausing");
    } else {
      return "countingDown";
    }
    return null;
  }

  /** No seated human is connected: a paused battle starts resuming. */
  release(): void {
    if (this.current === "paused") this.countdown("resuming");
  }

  /** Drops the countdown (the battle ended or was stopped). */
  stop(): void {
    this.clearTimer();
    this.current = null;
    this.pauser = null;
  }

  private countdown(state: PauseState): void {
    this.clearTimer();
    this.current = state;
    this.timer = {
      handle: this.timers.setTimeout(() => this.elapsed(), this.countdownMs),
      endsAt: this.timers.now() + this.countdownMs,
    };
    this.hooks.changed();
  }

  private elapsed(): void {
    this.timer = null;
    if (this.current === "pausing") {
      this.stand();
      return;
    }
    this.go();
  }

  /** The battle goes on. */
  private go(): void {
    this.current = null;
    this.pauser = null;
    this.hooks.hold(false);
    this.hooks.changed();
  }

  /** The battle stands still, paused. */
  private stand(): void {
    this.clearTimer();
    this.current = "paused";
    this.hooks.hold(true);
    this.hooks.changed();
  }

  private clearTimer(): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer.handle);
    this.timer = null;
  }
}
