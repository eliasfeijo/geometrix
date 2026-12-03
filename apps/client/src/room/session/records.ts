// The battles' logs and covers as the session screens keep them (M2 combat
// mode spec D34; plan sections 7 and 7.6, P16): a log fetched once, and each
// cover replayed lazily to its tick, a battle at a time, in the page's idle
// time, and kept while the page is open.

import type { Arena, BattleParams, BattleView } from "@geometrix/battle";
import type { RoomBattleRecord } from "@geometrix/protocol";
import { roomBattle } from "./api.ts";
import { BattleReplay } from "./replay.ts";

export type Cover = {
  arena: Arena;
  params: BattleParams;
  /** The view at the summary's cover tick: before the last kill lands. */
  view: BattleView;
};

/** Waits for idle time, then says whether there is some of it left. */
export type Idle = () => Promise<() => boolean>;

/** Real time a slice may take when the browser says it is never idle, ms. */
const SLICE_MS = 8;

export const browserIdle: Idle = () =>
  new Promise((resolve) => {
    const slice = (idleLeft: () => number) => {
      const end = performance.now() + Math.max(idleLeft(), SLICE_MS);
      resolve(() => performance.now() < end);
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback((d) => slice(() => d.timeRemaining()), {
        timeout: 500,
      });
    } else {
      window.setTimeout(() => slice(() => 0), 0);
    }
  });

export class SessionRecords {
  private readonly fetch: typeof roomBattle;
  private readonly idle: Idle;
  private readonly records = new Map<string, Promise<RoomBattleRecord>>();
  private readonly covers = new Map<string, Promise<Cover>>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(fetch: typeof roomBattle = roomBattle, idle: Idle = browserIdle) {
    this.fetch = fetch;
    this.idle = idle;
  }

  /** A battle's log, fetched once; a failed fetch may be asked again. */
  record(
    code: string,
    n: number,
    token: string | null,
  ): Promise<RoomBattleRecord> {
    return kept(this.records, `${code}/${n}`, () => this.fetch(code, n, token));
  }

  /** A battle's cover, after the covers asked for before it. */
  cover(code: string, n: number, token: string | null): Promise<Cover> {
    return kept(this.covers, `${code}/${n}`, () => {
      const next = this.queue.then(() => this.draw(code, n, token));
      this.queue = next.catch(() => {});
      return next;
    });
  }

  private async draw(
    code: string,
    n: number,
    token: string | null,
  ): Promise<Cover> {
    const record = await this.record(code, n, token);
    const replay = new BattleReplay(record.log);
    let go = await this.idle();
    while (!replay.runTo(record.summary.coverTick, go)) go = await this.idle();
    return {
      arena: replay.arena,
      params: record.log.params,
      view: replay.view(),
    };
  }
}

function kept<T>(
  map: Map<string, Promise<T>>,
  key: string,
  make: () => Promise<T>,
): Promise<T> {
  let value = map.get(key);
  if (value === undefined) {
    value = make();
    map.set(key, value);
    value.catch(() => map.delete(key));
  }
  return value;
}

/** The page's, kept for the session. */
export const sessionRecords = new SessionRecords();
