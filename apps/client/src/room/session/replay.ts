// A stored battle replayed in the browser (M2 combat mode spec S-3, S-4, D34;
// plan sections 7 and 7.7, P16): from its setup, params and each tick's
// commands, one tick at a time, so a page can spread it over its frames. The
// arena is the setup's own rows, which carry the zones the room drew (D37).

import {
  battleView,
  replayLog,
  serializeBattle,
  stepBattle,
  type BattleEvent,
  type BattleLog,
  type BattleState,
  type BattleView,
} from "@geometrix/battle";
import { sha256Hex } from "../../hash.ts";
import { EMPTY_TALLY, tallied, type Tally } from "../breakdown.ts";

export class BattleReplay {
  readonly log: BattleLog;
  private state: BattleState;
  private readonly commands: ReadonlyMap<number, unknown[]>;

  /** Throws on a log this version cannot replay (BattleVersionError). */
  constructor(log: BattleLog) {
    this.log = log;
    this.state = replayLog(log, { until: 0 });
    this.commands = new Map(log.commands.map((c) => [c.tick, c.commands]));
  }

  get arena(): BattleState["arena"] {
    return this.state.arena;
  }

  /** Ticks stepped so far. */
  get tick(): number {
    return this.state.tick;
  }

  /** Whether the log's last tick was stepped. */
  get done(): boolean {
    return this.state.tick >= this.log.ticks || this.state.ended !== null;
  }

  view(): BattleView {
    return battleView(this.state);
  }

  /** Each participant's cell now, by id: where this tick's effects stand. */
  cells(): Map<number, number> {
    return new Map(this.state.participants.map((p) => [p.id, p.cell]));
  }

  /** One tick, with its logged commands; nothing once done. */
  step(): BattleEvent[] {
    if (this.done) return [];
    return stepBattle(this.state, this.commands.get(this.state.tick) ?? []);
  }

  /** Steps up to `tick` while `go` allows; true when it got there. */
  runTo(tick: number, go: () => boolean = () => true): boolean {
    const target = Math.min(tick, this.log.ticks);
    while (this.state.tick < target && !this.done) {
      if (!go()) return false;
      this.step();
    }
    return true;
  }

  restart(): void {
    this.state = replayLog(this.log, { until: 0 });
  }

  /** S-4: whether the state reached has the stored final hash. */
  async matches(): Promise<boolean> {
    const text = serializeBattle(this.state);
    return (await sha256Hex(text)) === this.log.finalHash;
  }
}

/** A stored battle's tally, from a replay of its whole log. */
export function replayTally(log: BattleLog): Tally {
  const replay = new BattleReplay(log);
  let tally = EMPTY_TALLY;
  while (!replay.done) tally = tallied(tally, replay.step());
  return tally;
}
