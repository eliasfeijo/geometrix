import type { BattleView, ViewParticipant } from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import {
  applyBattleDelta,
  diffBattleView,
  emptyBattleSent,
  sentBattleView,
} from "../src/battle-delta.ts";

const participant = (id: number, cell: number): ViewParticipant => ({
  id,
  side: id - 1,
  name: `p${id}`,
  dna: "circle",
  cell,
  facing: "up",
  hp: 60,
  maxHp: 60,
  carry: { materia: 0, cristal: 0 },
  capacity: 10,
  controller: "gambits",
  reaction: "normal",
  cooldownTicks: 0,
  exitTicks: 0,
  kit: {
    held: 0,
    guard: false,
    stunTicks: 0,
    rootTicks: 0,
    dashing: false,
    dodgeCooldownTicks: 0,
    skillCooldownTicks: 0,
    charging: false,
    windup: null,
    opportunity: null,
  },
});

const start: BattleView = {
  tick: 60,
  countdownTicks: 0,
  idleTicks: 0,
  participants: [participant(1, 100), participant(2, 140)],
  projectiles: [],
  piles: [],
  ended: null,
};

/** The delta through JSON, as on the network. */
const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe("battle view deltas (junction F4)", () => {
  test("the first diff carries the whole view; an unchanged one only the tick", () => {
    const sent = emptyBattleSent();
    const first = diffBattleView(sent, start);
    expect(first.participants?.upsert).toEqual(start.participants);
    expect(sentBattleView(sent)).toEqual(start);
    expect(diffBattleView(sent, { ...start, tick: 61 })).toEqual({ tick: 61 });
  });

  test("changed fields, a new projectile, a death and the end rebuild the next view", () => {
    const sent = emptyBattleSent();
    diffBattleView(sent, start);
    const next: BattleView = {
      tick: 61,
      countdownTicks: 0,
      idleTicks: 0,
      participants: [
        { ...participant(1, 101), carry: { materia: 3, cristal: 0 } },
      ],
      projectiles: [
        {
          id: 5,
          owner: 1,
          side: 0,
          cell: 102,
          dir: "right",
          cellsLeft: 6,
          cellsPerSecond: 10,
          entryTick: 1,
          entryPoints: 0,
          fan: false,
          riposted: false,
        },
      ],
      piles: [{ id: 6, cell: 140, materia: 4, cristal: 1 }],
      ended: { tick: 61, winnerSide: 0 },
    };
    const delta = wire(diffBattleView(sent, next));
    expect(delta.participants).toEqual({
      upsert: [{ id: 1, cell: 101, carry: { materia: 3, cristal: 0 } }],
      remove: [2],
    });
    expect(delta.ended).toEqual({ tick: 61, winnerSide: 0 });
    expect(applyBattleDelta(start, delta)).toEqual(next);
    expect(sentBattleView(sent)).toEqual(next);
  });

  test("the previous view is left untouched", () => {
    const sent = emptyBattleSent();
    diffBattleView(sent, start);
    const before = wire(start);
    const delta = wire(
      diffBattleView(sent, {
        ...start,
        tick: 61,
        participants: [participant(1, 99), participant(2, 140)],
      }),
    );
    const after = applyBattleDelta(start, delta);
    expect(start).toEqual(before);
    expect(after.participants[1]).toBe(start.participants[1]);
  });

  test("a kit change goes out whole and alone, and the round trip rebuilds it", () => {
    const sent = emptyBattleSent();
    diffBattleView(sent, start);
    const kit = {
      ...start.participants[0]!.kit,
      held: 7,
      guard: true,
      stunTicks: 4,
      dashing: true,
      dodgeCooldownTicks: 20,
      skillCooldownTicks: 5,
      charging: true,
    };
    const next: BattleView = {
      ...start,
      tick: 61,
      participants: [{ ...participant(1, 100), kit }, participant(2, 140)],
    };
    const delta = wire(diffBattleView(sent, next));
    expect(delta.participants).toEqual({ upsert: [{ id: 1, kit }] });
    const rebuilt = applyBattleDelta(start, delta);
    expect(rebuilt.participants[0]!.kit).toEqual(kit);
    expect(rebuilt).toEqual(next);
    expect(rebuilt.participants[1]).toBe(start.participants[1]);
    expect(sentBattleView(sent)).toEqual(next);
  });

  test("the bar sends a change every tick for the holder only", () => {
    const sent = emptyBattleSent();
    let previous: BattleView = start;
    diffBattleView(sent, previous);
    for (let held = 1; held <= 3; held++) {
      const kit = { ...previous.participants[0]!.kit, held };
      const next: BattleView = {
        ...previous,
        tick: previous.tick + 1,
        participants: [
          { ...participant(1, 100), kit },
          previous.participants[1]!,
        ],
      };
      const delta = wire(diffBattleView(sent, next));
      expect(delta.participants).toEqual({ upsert: [{ id: 1, kit }] });
      previous = applyBattleDelta(previous, delta);
      expect(previous).toEqual(next);
    }
  });

  test("a wind-up rebuilt with the same content is not sent again (K+ F6)", () => {
    const sent = emptyBattleSent();
    const windup = () => ({
      id: 9,
      dir: "right" as const,
      impactTick: 70,
      cells: [101, 102],
    });
    const kit = (w: ReturnType<typeof windup> | null) => ({
      ...start.participants[0]!.kit,
      windup: w,
    });
    const view = (tick: number, w: ReturnType<typeof windup> | null) => ({
      ...start,
      tick,
      participants: [
        { ...participant(1, 100), kit: kit(w) },
        start.participants[1]!,
      ],
    });
    diffBattleView(sent, start);
    // It starts: the kit goes out once.
    const opened = wire(diffBattleView(sent, view(61, windup())));
    expect(opened.participants).toEqual({
      upsert: [{ id: 1, kit: kit(windup()) }],
    });
    // The next view rebuilds the object: nothing but the tick.
    expect(diffBattleView(sent, view(62, windup()))).toEqual({ tick: 62 });
    // The sent copy is its own: the view's object changing later does not
    // change what the next diff compares against.
    const live = view(63, windup());
    live.participants[0]!.kit.windup!.cells.push(103);
    const changed = wire(diffBattleView(sent, live));
    expect(changed.participants).toEqual({
      upsert: [{ id: 1, kit: live.participants[0]!.kit }],
    });
    // It ends.
    const closed = wire(diffBattleView(sent, view(64, null)));
    expect(closed.participants).toEqual({
      upsert: [{ id: 1, kit: kit(null) }],
    });
  });
});
