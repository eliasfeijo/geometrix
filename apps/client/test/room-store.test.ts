import type { BattleSummary } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import type { RoomAck } from "../src/room/connection.ts";
import {
  playedSeat,
  RoomControl,
  RoomStore,
  type RoomLink,
} from "../src/room/store.ts";
import { roomView, testBattle, welcome } from "./room-helpers.ts";

const SUMMARY: BattleSummary = {
  arena: "duelo-1x1",
  winnerSide: 0,
  ticks: 100,
  participants: [],
  rtt: [],
  badges: [],
  moments: [],
  coverTick: 99,
};

function opened(training = false) {
  const store = new RoomStore();
  store.receive(
    welcome(
      training
        ? { training: [1] }
        : { phase: "running", battle: 1, startIssue: "battleRunning" },
    ),
    0,
  );
  const battle = testBattle();
  store.receive(battle.open(training), 10);
  return { store, battle };
}

describe("the room's store", () => {
  it("builds the battle screen from its opening and frames", () => {
    const { store, battle } = opened();
    expect(store.screen.value?.previous).toBeNull();
    store.receive(battle.frame(), 60);
    store.receive(battle.frame(9), 110);
    const screen = store.screen.value!;
    expect(screen.current.tick).toBe(1);
    expect(screen.at).toBe(60);
    expect(playedSeat(screen, 1)).toBe(1);
    expect(playedSeat(screen, 2)).toBeNull();
  });

  it("drops the room's battle screen once the room has no battle", () => {
    const { store } = opened();
    store.receive(
      { type: "roomState", room: roomView({ phase: "result", battle: 1 }) },
      20,
    );
    expect(store.screen.value).not.toBeNull();
    store.receive({ type: "roomState", room: roomView() }, 30);
    expect(store.screen.value).toBeNull();
  });

  it("drops a training's screen once one no longer trains", () => {
    const { store } = opened(true);
    const state = (training: number[]) => ({
      type: "roomState" as const,
      room: roomView({ training, battle: 4, phase: "running" }),
    });
    store.receive(state([1, 2]), 20);
    expect(store.screen.value?.training).toBe(true);
    store.receive(state([2]), 30);
    expect(store.screen.value).toBeNull();
  });

  it("keeps the hold of the battle on screen, with who paused", () => {
    const { store } = opened();
    const hold = {
      type: "roomHold" as const,
      battle: 1,
      state: "pausing" as const,
      remainingMs: 3000,
      by: 2,
    };
    store.receive({ ...hold, battle: 5 }, 100);
    expect(store.hold.value).toBeNull();
    store.receive(hold, 100);
    expect(store.hold.value).toEqual({ state: "pausing", endsAt: 3100, by: 2 });
    store.receive({ ...hold, state: null, remainingMs: null, by: null }, 200);
    expect(store.hold.value).toBeNull();
    store.receive(hold, 100);
    store.setStatus("reconnecting");
    expect(store.hold.value).toBeNull();
  });

  it("keeps the room's result and a training's apart", () => {
    const { store, battle } = opened(true);
    const result = {
      type: "roomResult" as const,
      summary: SUMMARY,
      remainingMs: null,
    };
    store.receive({ ...result, battle: 7, training: false }, 40);
    store.receive({ ...result, battle: 1, training: true }, 50);
    expect(store.result.value).toMatchObject({ battle: 7, at: 40 });
    expect(store.trainingResult.value).toMatchObject({ battle: 1, at: 50 });
    // A training started again has no result yet.
    store.receive(battle.open(true, 2), 60);
    expect(store.trainingResult.value).toBeNull();
    expect(store.result.value?.battle).toBe(7);
  });

  it("forgets the screen at a new welcome", () => {
    const { store } = opened();
    store.receive(welcome(), 90);
    expect(store.screen.value).toBeNull();
    expect(store.info.value?.pauseCountdownMs).toBe(3000);
  });
});

describe("the room's requests", () => {
  const link = (answer: RoomAck, sent: unknown[]): RoomLink => ({
    command: async (c) => (sent.push(c), answer),
    battleInput: async (battle, c) => (sent.push([battle, c]), answer),
    battlePause: async (battle) => (sent.push(["pause", battle]), answer),
  });

  it("sends inputs and P to the battle on screen", async () => {
    const { store } = opened();
    const sent: unknown[] = [];
    const control = new RoomControl(
      store,
      link({ ok: true, tick: 1 }, sent),
      () => 5,
    );
    control.input({ type: "attackOnce", id: 1 });
    control.pause();
    expect(sent).toEqual([
      [1, { type: "attackOnce", id: 1 }],
      ["pause", 1],
    ]);
  });

  it("says why a command was refused, in the room's words", async () => {
    const store = new RoomStore();
    const control = new RoomControl(
      store,
      link({ ok: false, reason: "inBattle" }, []),
      () => 5,
    );
    expect(
      await control.send({ type: "train", dna: "square", botDna: "circle" }),
    ).toBe(false);
    expect(store.notices.value.map((n) => n.text)).toEqual([
      "Você está na batalha: não dá para treinar agora.",
    ]);
  });
});
