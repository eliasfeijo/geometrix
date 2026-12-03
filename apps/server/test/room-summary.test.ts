// A room battle's summary (M2 combat mode spec D19, D26, D32, D33; plan
// section 5, P12): counters, kills, badges and moments on hand-built events,
// and a real battle's counters against the battle's own totals.

import {
  presetGambits,
  type BattleEvent,
  type BattleEventBody,
  type Dna,
  type ParticipantRef,
  type Result,
} from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import { arenaCatalog } from "../src/room/arenas.ts";
import { RoomBattle, type BattleSeat } from "../src/room/battle.ts";
import { fighter, roomKits } from "../src/room/model.ts";
import { loadRoomParams } from "../src/room/params.ts";
import { scoreInput, summarize } from "../src/room/summary.ts";
import { FakeTimers, testBattleParams, testParams } from "./helpers.ts";

const BADGES = loadRoomParams(
  new URL("../../../params/room.json", import.meta.url),
).badges;

type Who = { id: number; side: number; dna: Dna; player: number | null };

const ref = (w: Who): ParticipantRef => ({
  id: w.id,
  side: w.side,
  dna: w.dna,
  name: `p${w.id}`,
});

/** Events from bodies at their ticks, indexed within each tick. */
function events(list: [number, BattleEventBody][]): BattleEvent[] {
  const index = new Map<number, number>();
  return list.map(([tick, body]) => {
    const i = index.get(tick) ?? 0;
    index.set(tick, i + 1);
    return { ...body, tick, index: i } as BattleEvent;
  });
}

const seatsOf = (who: Who[]): BattleSeat[] =>
  who.map((w, place) => ({
    side: w.side,
    place,
    player: w.player,
    participant: w.id,
  }));

/** The ended event: `won` for the winner side's survivors. */
function endedAt(
  tick: number,
  who: Who[],
  winnerSide: number | null,
  dead: number[],
  hp: (w: Who) => number = () => 100,
): [number, BattleEventBody] {
  const results: Result[] = who.map((w) => ({
    participant: ref(w),
    outcome: dead.includes(w.id)
      ? "died"
      : w.side === winnerSide
        ? "won"
        : "died",
    hp: dead.includes(w.id) ? 0 : hp(w),
    maxHp: 100,
    carry: { materia: 0, cristal: 0 },
    dealt: 0,
    taken: 0,
  }));
  return [tick, { type: "ended", winnerSide, results, piles: [] }];
}

const hit = (
  by: Who,
  target: Who,
  damage: number,
  backstab = false,
): BattleEventBody => ({
  type: "hit",
  by: ref(by),
  target: ref(target),
  damage,
  hp: 0,
  cell: 0,
  ...(backstab ? { backstab: true as const } : {}),
});

const died = (who: Who, by: Who | null): BattleEventBody => ({
  type: "died",
  participant: ref(who),
  by: by === null ? null : ref(by),
  cell: 0,
});

const sq = (id: number, side: number, player: number | null = null): Who => ({
  id,
  side,
  dna: "square",
  player,
});
const tri = (id: number, side: number, player: number | null = null): Who => ({
  id,
  side,
  dna: "triangle",
  player,
});

describe("counters (D26)", () => {
  test("each event counts for its participant as kit-uses maps it", () => {
    const a = tri(1, 0, 10);
    const b = sq(2, 1, 11);
    const p = ref(a);
    const summary = summarize({
      arena: "3x3",
      seats: seatsOf([a, b]),
      events: events([
        [5, { type: "dodge", participant: p, dir: "up" }],
        [6, { type: "guard", participant: p, up: true }],
        [7, { type: "guard", participant: p, up: false }],
        [
          8,
          {
            type: "strike",
            participant: ref(b),
            dir: "up",
            chargePermille: 500,
          },
        ],
        [8, { type: "charge", participant: ref(b), dir: "up" }],
        [
          9,
          {
            type: "parried",
            participant: p,
            from: ref(b),
            threat: 1,
            kind: "melee",
            cell: 0,
          },
        ],
        [
          10,
          {
            type: "perfectParry",
            participant: p,
            from: ref(b),
            threat: 2,
            kind: "melee",
            cell: 0,
          },
        ],
        [11, { type: "riposte", participant: p, kind: "melee", dir: "up" }],
        [
          12,
          {
            type: "shadowStep",
            participant: p,
            target: ref(b),
            from: 0,
            cell: 1,
            dir: "up",
          },
        ],
        [13, hit(a, b, 30)],
        [14, hit(a, b, 60, true)],
        [14, hit(b, a, 20)],
        [15, { type: "fan", participant: ref(b), dir: "up", range: 3 }],
        [16, died(b, a)],
        endedAt(16, [a, b], 0, [2]),
      ]),
      rtt: new Map(),
      badges: BADGES,
    });
    const [ta, tb] = summary.participants;
    expect(ta).toMatchObject({
      participant: 1,
      side: 0,
      player: 10,
      dna: "triangle",
      outcome: "won",
      hits: 2,
      dealt: 90,
      taken: 20,
      kills: 1,
      deaths: 0,
      dodges: 1,
      guards: 1,
      parries: 2,
      perfectParries: 1,
      ripostes: 1,
      shadowSteps: 1,
      backstabs: 1,
    });
    expect(tb).toMatchObject({
      hits: 1,
      dealt: 20,
      taken: 90,
      kills: 0,
      deaths: 1,
      strikes: 1,
      charges: 1,
      fans: 1,
      outcome: "died",
    });
    expect(summary.winnerSide).toBe(0);
    expect(summary.ticks).toBe(17);
    expect(scoreInput(summary)).toEqual({
      winnerSide: 0,
      participants: [
        { side: 0, kills: 1, deaths: 0 },
        { side: 1, kills: 0, deaths: 1 },
      ],
    });
  });

  test("the RTT per player: median and 95th percentile, whole ms", () => {
    const a = sq(1, 0, 10);
    const b = sq(2, 1, 11);
    const samples = Array.from({ length: 20 }, (_, i) => 10 * (i + 1) + 0.4);
    const summary = summarize({
      arena: "3x3",
      seats: seatsOf([a, b]),
      events: events([endedAt(1, [a, b], null, [])]),
      rtt: new Map([
        [11, [5]],
        [10, samples],
        [12, []],
      ]),
      badges: BADGES,
    });
    expect(summary.rtt).toEqual([
      { player: 10, samples: 20, medianMs: 100, p95Ms: 190 },
      { player: 11, samples: 1, medianMs: 5, p95Ms: 5 },
    ]);
  });
});

describe("badges (D32) and moments (D33)", () => {
  test("a player's multi-kill names its count and the last kill; a bot's earns none", () => {
    const a = sq(1, 0, 10);
    const bot = sq(2, 0, null);
    const foes = [3, 4, 5, 6, 7, 8].map((id) => sq(id, 1));
    const all = [a, bot, ...foes];
    const summary = summarize({
      arena: "3x3",
      seats: seatsOf(all),
      events: events([
        [10, died(foes[0]!, a)],
        [20, died(foes[1]!, a)],
        [30, died(foes[2]!, a)],
        [40, died(foes[3]!, bot)],
        [41, died(foes[4]!, bot)],
        [42, died(foes[5]!, bot)],
        endedAt(42, all, 0, [3, 4, 5, 6, 7, 8]),
      ]),
      rtt: new Map(),
      badges: BADGES,
    });
    expect(summary.badges.filter((b) => b.kind === "multiKill")).toEqual([
      { kind: "multiKill", participant: 1, tick: 30, count: 3 },
    ]);
    expect(summary.moments.filter((m) => m.kind !== "kill")).toEqual([
      { kind: "multiKill", tick: 30, participant: 1 },
    ]);
    expect(summary.moments.filter((m) => m.kind === "kill")).toHaveLength(6);
    expect(summary.coverTick).toBe(42);
  });

  test("a lone winner at 25% HP or less; not above", () => {
    const a = sq(1, 0, 10);
    const b = sq(2, 0, 11);
    const c = sq(3, 1, 12);
    const run = (hp: number) =>
      summarize({
        arena: "3x3",
        seats: seatsOf([a, b, c]),
        events: events([
          [5, died(b, c)],
          [9, died(c, a)],
          endedAt(9, [a, b, c], 0, [2, 3], () => hp),
        ]),
        rtt: new Map(),
        badges: BADGES,
      }).badges;
    expect(run(25)).toEqual([{ kind: "loneWinner", participant: 1, tick: 9 }]);
    expect(run(26)).toEqual([]);
  });

  test("flawless: at least two per side and nobody of the winning side died", () => {
    const team = [sq(1, 0), sq(2, 0), sq(3, 1), sq(4, 1)];
    const summary = summarize({
      arena: "3x3",
      seats: seatsOf(team),
      events: events([
        [5, died(team[2]!, team[0]!)],
        [6, died(team[3]!, team[1]!)],
        endedAt(6, team, 0, [3, 4]),
      ]),
      rtt: new Map(),
      badges: BADGES,
    });
    expect(summary.badges).toEqual([{ kind: "flawless", side: 0, tick: 6 }]);
    // A duel is too small for it.
    const duel = [sq(1, 0), sq(2, 1)];
    const one = summarize({
      arena: "3x3",
      seats: seatsOf(duel),
      events: events([[5, died(duel[1]!, duel[0]!)], endedAt(5, duel, 0, [2])]),
      rtt: new Map(),
      badges: BADGES,
    });
    expect(one.badges).toEqual([]);
  });

  test("the duelist's combo: parry, riposte, shadow step, then a backstab that kills", () => {
    const t = tri(1, 0, 10);
    const s = sq(2, 1);
    const p = ref(t);
    const steps: [number, BattleEventBody][] = [
      [
        3,
        {
          type: "parried",
          participant: p,
          from: ref(s),
          threat: 1,
          kind: "melee",
          cell: 0,
        },
      ],
      [4, { type: "riposte", participant: p, kind: "melee", dir: "up" }],
      [
        6,
        {
          type: "shadowStep",
          participant: p,
          target: ref(s),
          from: 0,
          cell: 1,
          dir: "up",
        },
      ],
    ];
    const kill: [number, BattleEventBody][] = [
      [8, hit(t, s, 100, true)],
      [8, died(s, t)],
      endedAt(8, [t, s], 0, [2]),
    ];
    const run = (list: [number, BattleEventBody][]) =>
      summarize({
        arena: "3x3",
        seats: seatsOf([t, s]),
        events: events(list),
        rtt: new Map(),
        badges: BADGES,
      });
    const combo = run([...steps, ...kill]);
    expect(combo.badges).toEqual([
      { kind: "duelistCombo", participant: 1, tick: 8 },
    ]);
    expect(combo.moments).toEqual([
      { kind: "kill", tick: 8, participant: 1, target: 2 },
      { kind: "backstabKill", tick: 8, participant: 1, target: 2 },
      { kind: "duelistCombo", tick: 8, participant: 1 },
    ]);
    // Out of order: the riposte before the parry.
    expect(run([steps[1]!, steps[0]!, steps[2]!, ...kill]).badges).toEqual([]);
    // A backstab that does not kill, then a plain kill.
    const plain: [number, BattleEventBody][] = [
      [7, hit(t, s, 10, true)],
      [8, hit(t, s, 90)],
      [8, died(s, t)],
      endedAt(8, [t, s], 0, [2]),
    ];
    expect(run([...steps, ...plain]).badges).toEqual([]);
  });

  test("one against many: two kills while the last of its side", () => {
    const a = sq(1, 0, 10);
    const b = sq(2, 0, 11);
    const foes = [sq(3, 1), sq(4, 1), sq(5, 1)];
    const all = [a, b, ...foes];
    const summary = summarize({
      arena: "3x3",
      seats: seatsOf(all),
      events: events([
        // A kill before b dies is not alone.
        [3, died(foes[0]!, a)],
        [4, died(b, foes[1]!)],
        [7, died(foes[1]!, a)],
        [9, died(foes[2]!, a)],
        endedAt(9, all, 0, [2, 3, 4, 5]),
      ]),
      rtt: new Map(),
      badges: BADGES,
    });
    expect(summary.badges).toEqual([
      { kind: "multiKill", participant: 1, tick: 9, count: 3 },
      { kind: "oneAgainstMany", participant: 1, tick: 9, count: 2 },
    ]);
  });

  test("a side of one earns no one against many (D56)", () => {
    const a = sq(1, 0);
    const all = [a, sq(2, 1, null), sq(3, 2, null)];
    const summary = summarize({
      arena: "tres-1x1x1",
      seats: seatsOf(all),
      events: events([
        [3, died(all[1]!, a)],
        [7, died(all[2]!, a)],
        endedAt(7, all, 0, [2, 3]),
      ]),
      rtt: new Map(),
      badges: BADGES,
    });
    expect(summary.badges.map((b) => b.kind)).not.toContain("oneAgainstMany");
  });

  test("perfect parries and broken guards are moments; with no kill the cover is the last tick", () => {
    const t = tri(1, 0);
    const s = sq(2, 1);
    const summary = summarize({
      arena: "3x3",
      seats: seatsOf([t, s]),
      events: events([
        [4, { type: "guardBroken", participant: ref(t), by: ref(s) }],
        [
          2,
          {
            type: "perfectParry",
            participant: ref(t),
            from: ref(s),
            threat: 1,
            kind: "projectile",
            cell: 0,
          },
        ],
        endedAt(600, [t, s], null, []),
      ]),
      rtt: new Map(),
      badges: BADGES,
    });
    expect(summary.moments).toEqual([
      { kind: "perfectParry", tick: 2, participant: 1, target: 2 },
      { kind: "guardBroken", tick: 4, participant: 2, target: 1 },
    ]);
    expect(summary.coverTick).toBe(600);
    expect(summary.winnerSide).toBeNull();
  });

  test("a battle that has not ended has no summary", () => {
    expect(() =>
      summarize({
        arena: "3x3",
        seats: [],
        events: [],
        rtt: new Map(),
        badges: BADGES,
      }),
    ).toThrow(/not ended/);
  });
});

test("a real battle's counters agree with the battle's own totals", () => {
  const kits = roomKits(testParams());
  const arena = arenaCatalog().find((a) => a.name === "3x3")!;
  const timers = new FakeTimers();
  const dnas: Dna[] = ["square", "triangle", "circle"];
  const side = (s: number) =>
    dnas.map((dna) =>
      fighter(`${dna}${s}`, dna, presetGambits("frontline"), "hard", kits),
    );
  const battle = new RoomBattle({
    id: 1,
    arena: "3x3",
    training: false,
    setup: {
      rule: "grid",
      arena: [...arena.rows],
      seed: 11,
      sides: [side(0), side(1)],
    },
    params: testBattleParams(),
    seats: [0, 1].flatMap((s) =>
      [0, 1, 2].map((place) => ({ side: s, place, player: null })),
    ),
    timers,
    maxCatchUp: 40,
    pauseCountdownMs: 3000,
    connected: () => false,
  });
  battle.start();
  for (let i = 0; i < 100_000 && battle.status === "running"; i++)
    timers.advance(50);
  const ended = battle.events.find((e) => e.type === "ended");
  expect(ended?.type).toBe("ended");
  if (ended?.type !== "ended") return;
  const summary = summarize({
    arena: "3x3",
    seats: battle.seats,
    events: battle.events,
    rtt: battle.rtt,
    badges: BADGES,
  });
  for (const p of summary.participants) {
    const result = ended.results.find(
      (r) => r.participant.id === p.participant,
    )!;
    expect([p.dealt, p.taken]).toEqual([result.dealt, result.taken]);
    expect(p.deaths).toBe(result.outcome === "died" ? 1 : 0);
  }
  const kills = summary.participants.reduce((n, p) => n + p.kills, 0);
  const deaths = summary.participants.reduce((n, p) => n + p.deaths, 0);
  expect(kills).toBeLessThanOrEqual(deaths);
  expect(deaths).toBeGreaterThan(0);
  expect(summary.ticks).toBe(battle.state.tick);
});
