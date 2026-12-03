// A room's running battle (M2 combat mode spec B-1..B-3, B-6, D16, D22; plan
// section 4, P2-P4) on a fake clock: control on tick 0, at a disconnect and
// a reconnect, in the log; inputs only from the seat's player; the frames;
// the end; the stop; and the humans' pause with its clock stopped.

import { replayLog, type BattleSetup } from "@geometrix/battle";
import { applyBattleDelta } from "@geometrix/protocol";
import { describe, expect, test } from "vitest";
import { battleHash } from "../src/hash.ts";
import { arenaCatalog } from "../src/room/arenas.ts";
import {
  RoomBattle,
  type RoomFrame,
  type RoomHold,
} from "../src/room/battle.ts";
import { fighter, roomKits, type Seat } from "../src/room/model.ts";
import { presetGambits } from "@geometrix/battle";
import { FakeTimers, testBattleParams, testParams } from "./helpers.ts";

const kits = roomKits(testParams());
const params = testBattleParams();
const TICK = 1000 / params.tick.ticksPerSecond;
const COUNTDOWN = 3000;
const duel = arenaCatalog().find((a) => a.name === "duelo-1x1")!;

/** A duel of two squares: player 1 on side 0, player 2 (or a bot) on side 1. */
function duelSetup(seed = 7): BattleSetup {
  const square = (name: string) =>
    fighter(name, "square", presetGambits("frontline"), "hard", kits);
  return {
    rule: "grid",
    arena: [...duel.rows],
    seed,
    sides: [[square("Ana")], [square("Bia")]],
  };
}

function battleOf(
  seats: Seat[],
  online: Set<number>,
  timers = new FakeTimers(),
): {
  battle: RoomBattle;
  timers: FakeTimers;
  frames: RoomFrame[];
  holds: RoomHold[];
} {
  const battle = new RoomBattle({
    id: 3,
    arena: "duelo-1x1",
    training: false,
    setup: duelSetup(),
    params,
    seats,
    timers,
    maxCatchUp: 40,
    pauseCountdownMs: COUNTDOWN,
    connected: (player) => online.has(player),
  });
  const frames: RoomFrame[] = [];
  const holds: RoomHold[] = [];
  battle.onFrame((frame) => frames.push(frame));
  battle.onHold((hold) => holds.push(hold));
  battle.start();
  return { battle, timers, frames, holds };
}

const two: Seat[] = [
  { side: 0, place: 0, player: 1 },
  { side: 1, place: 0, player: 2 },
];

const controls = (battle: RoomBattle) =>
  battle.log.commands.flatMap((entry) =>
    entry.commands
      .filter((c) => (c as { type: string }).type === "control")
      .map((c) => ({ tick: entry.tick, ...(c as object) })),
  );

describe("control (P4, B-3, D22)", () => {
  test("tick 0 hands each connected player's seat to them; the rest stay under gambits", () => {
    const { battle, timers } = battleOf(two, new Set([1]));
    expect(battle.seats.map((s) => s.participant)).toEqual([1, 2]);
    timers.advance(TICK);
    expect(battle.state.tick).toBe(1);
    expect(controls(battle)).toEqual([
      { tick: 0, type: "control", id: 1, controller: "human" },
    ]);
    expect(battle.state.participants.map((p) => p.controller)).toEqual([
      "human",
      "gambits",
    ]);
  });

  test("a disconnect hands the participant to its gambits, a reconnect back, in the log", () => {
    const online = new Set([1, 2]);
    const { battle, timers } = battleOf(two, online);
    timers.advance(TICK);
    online.delete(2);
    battle.playerDisconnected(2);
    timers.advance(TICK);
    online.add(2);
    battle.playerConnected(2);
    // Twice is once.
    battle.playerConnected(2);
    timers.advance(TICK);
    expect(controls(battle)).toEqual([
      { tick: 0, type: "control", id: 1, controller: "human" },
      { tick: 0, type: "control", id: 2, controller: "human" },
      { tick: 1, type: "control", id: 2, controller: "gambits" },
      { tick: 2, type: "control", id: 2, controller: "human" },
    ]);
  });

  test("inputs only from the seat's player, applied on the next tick after the room's control", () => {
    const { battle, timers } = battleOf(two, new Set([1, 2]));
    const intent = {
      type: "intent",
      id: 1,
      move: "right",
      attack: false,
    } as const;
    expect(battle.input(2, intent)).toBe("notYourParticipant");
    expect(battle.input(3, intent)).toBe("notYourParticipant");
    expect(battle.input(1, intent)).toBeNull();
    timers.advance(TICK);
    expect(battle.log.commands[0]!.commands).toEqual([
      { type: "control", id: 1, controller: "human" },
      { type: "control", id: 2, controller: "human" },
      intent,
    ]);
    expect(battle.state.participants[0]!.intent.move).toBe("right");
  });
});

describe("frames and the end (B-2, B-4)", () => {
  test("a frame per tick whose deltas rebuild the view; the end is told once; the log replays", () => {
    const { battle, timers, frames } = battleOf(
      [
        { side: 0, place: 0, player: null },
        { side: 1, place: 0, player: null },
      ],
      new Set(),
    );
    let ends = 0;
    battle.onEnd(() => ends++);
    let view = battle.opening();
    let guard = 0;
    while (battle.status === "running" && guard++ < 10_000)
      timers.advance(TICK);
    expect(battle.state.ended).not.toBeNull();
    expect(ends).toBe(1);
    expect(frames).toHaveLength(battle.state.tick);
    for (const frame of frames) view = applyBattleDelta(view, frame.delta);
    expect(JSON.stringify(view)).toBe(JSON.stringify(battle.opening()));
    expect(battle.events.length).toBe(
      frames.reduce((n, f) => n + f.events.length, 0),
    );
    expect(battle.events.at(-1)!.type).toBe("ended");
    // The clock stopped by itself.
    const tick = battle.state.tick;
    timers.advance(10 * TICK);
    expect(battle.state.tick).toBe(tick);
    battle.log.finalHash = battleHash(battle.state);
    expect(battleHash(replayLog(battle.log))).toBe(battle.log.finalHash);
    expect(battle.input(1, { type: "attackOnce", id: 1 })).toBe("noBattle");
  });

  test("a disconnect and a reconnect mid-battle replay to the same hash", () => {
    const online = new Set([1, 2]);
    const { battle, timers } = battleOf(two, online);
    timers.advance(20 * TICK);
    battle.input(1, { type: "intent", id: 1, move: "right", attack: true });
    timers.advance(20 * TICK);
    online.delete(2);
    battle.playerDisconnected(2);
    timers.advance(40 * TICK);
    online.add(2);
    battle.playerConnected(2);
    timers.advance(40 * TICK);
    expect(battleHash(replayLog(battle.log))).toBe(battleHash(battle.state));
  });

  test("a stop ends the battle with nothing told", () => {
    const { battle, timers, frames } = battleOf(two, new Set([1, 2]));
    let ends = 0;
    battle.onEnd(() => ends++);
    timers.advance(5 * TICK);
    battle.stop();
    timers.advance(50 * TICK);
    expect(battle.status).toBe("ended");
    expect(battle.state.tick).toBe(5);
    expect(frames).toHaveLength(5);
    expect(ends).toBe(0);
    expect(battle.requestPause(1)).toBe("noBattle");
  });

  test("RTT samples are kept per player while the battle runs", () => {
    const { battle } = battleOf(two, new Set([1, 2]));
    battle.sample(1, 40);
    battle.sample(1, 60);
    battle.sample(2, 80);
    battle.stop();
    battle.sample(2, 999);
    expect([...battle.rtt]).toEqual([
      [1, [40, 60]],
      [2, [80]],
    ]);
  });
});

describe("the pause (B-6, P3)", () => {
  test("pausing runs, paused stands still with its clock stopped, resuming counts down, then it runs", () => {
    const { battle, timers, holds } = battleOf(two, new Set([1, 2]));
    timers.advance(TICK);
    expect(battle.requestPause(1)).toBeNull();
    expect(battle.hold()).toEqual({
      battle: 3,
      state: "pausing",
      remainingMs: COUNTDOWN,
      by: 1,
    });
    expect(battle.requestPause(2)).toBe("countingDown");
    // The battle runs through the pausing countdown; the tick due at its
    // very end comes after it, so it is held.
    timers.advance(COUNTDOWN);
    expect(battle.state.tick).toBe(COUNTDOWN / TICK);
    expect(battle.hold()).toEqual({
      battle: 3,
      state: "paused",
      remainingMs: null,
      by: 1,
    });
    const tick = battle.state.tick;
    timers.advance(60_000);
    expect(battle.state.tick).toBe(tick);
    // While held, only the latest intent waits; one-shots are dropped.
    battle.input(1, { type: "intent", id: 1, move: "right", attack: false });
    battle.input(1, { type: "attackOnce", id: 1 });
    battle.input(1, { type: "intent", id: 1, move: null, attack: false });
    expect(battle.requestPause(2)).toBeNull();
    // Another player resumes: `by` stays whoever paused.
    expect(battle.hold()).toMatchObject({ state: "resuming", by: 1 });
    timers.advance(COUNTDOWN - 1);
    expect(battle.state.tick).toBe(tick);
    timers.advance(1);
    expect(battle.hold()).toMatchObject({ state: null, by: null });
    // Time held is not owed: one tick after the resume, one tick more.
    timers.advance(TICK);
    expect(battle.state.tick).toBe(tick + 1);
    const last = battle.log.commands.at(-1)!;
    expect(last).toEqual({
      tick,
      commands: [{ type: "intent", id: 1, move: null, attack: false }],
    });
    expect(holds.map((h) => h.state)).toEqual([
      "pausing",
      "paused",
      "resuming",
      null,
    ]);
  });

  test("P is refused to a player with no participant in the arena", () => {
    const { battle, timers } = battleOf(
      [
        { side: 0, place: 0, player: 1 },
        { side: 1, place: 0, player: null },
      ],
      new Set([1, 2]),
    );
    timers.advance(TICK);
    expect(battle.requestPause(2)).toBe("notControlling");
    expect(battle.requestPause(1)).toBeNull();
  });

  test("a paused battle with no seated human connected starts resuming", () => {
    const online = new Set([1, 2]);
    const { battle, timers } = battleOf(two, online);
    battle.requestPause(1);
    timers.advance(COUNTDOWN);
    expect(battle.hold().state).toBe("paused");
    online.delete(1);
    battle.playerDisconnected(1);
    expect(battle.hold().state).toBe("paused");
    online.delete(2);
    battle.playerDisconnected(2);
    expect(battle.hold().state).toBe("resuming");
  });
});
