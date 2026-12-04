// The open room's automatic battles (M2 friends' playtest spec section 11,
// D15-D19, D21): its own start after the result, the form drawn together
// then against with bots on normal in the places left, each player's DNA in
// turn unless they keep it, and the away players back to watching.

import { DEFAULT_PRESETS, DNAS } from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import { arenaCatalog } from "../src/room/arenas.ts";
import {
  autoForm,
  botsForm,
  firstDna,
  nextDna,
  openFormats,
  turnOf,
  type Turn,
} from "../src/room/auto.ts";
import type { RoomBattle } from "../src/room/battle.ts";
import {
  createRoom,
  roomKits,
  startIssue,
  type RoomModel,
} from "../src/room/model.ts";
import { loadRoomParams } from "../src/room/params.ts";
import type { RoomHost } from "../src/room/room.ts";
import { Rooms } from "../src/room/rooms.ts";
import { FakeTimers, testBattleParams, testParams } from "./helpers.ts";

const roomParams = loadRoomParams(
  new URL("../../../params/room.json", import.meta.url),
);
const { resultMs } = roomParams.times;
const { startDelayMs } = roomParams.open;
const params = testBattleParams();
const TICK = 1000 / params.tick.ticksPerSecond;
const catalog = arenaCatalog();
const formats = openFormats(catalog);

/** Draws that cycle through 0, 1, 2, ... so every choice gets its turn. */
function cycle(start = 0): (n: number) => number {
  let next = start;
  return (n) => next++ % n;
}

describe("the form (D16-D19)", () => {
  test("the six presets' formats", () => {
    expect(formats).toEqual([
      { arena: "duelo-1x1", sizes: [1, 1] },
      { arena: "3x3", sizes: [3, 3] },
      { arena: "5x5", sizes: [5, 5] },
      { arena: "tres-1x1x1", sizes: [1, 1, 1] },
      { arena: "tres-3x3x3", sizes: [3, 3, 3] },
      { arena: "tres-5x5x5", sizes: [5, 5, 5] },
    ]);
  });

  test("property: 1-20 humans, both turns, every draw: a form that starts", () => {
    for (let n = 1; n <= 20; n++) {
      for (const turn of ["together", "against"] as Turn[]) {
        for (let start = 0; start < 6; start++) {
          const humans = Array.from({ length: n }, (_, i) => ({
            player: i + 2,
            dna: firstDna(i + 2),
          }));
          const form = autoForm(humans, turn, formats, cycle(start))!;
          const label = `${n} humans, ${turn}, draw ${start}`;
          let model: RoomModel = createRoom(
            "abc",
            { name: "A", tokenHash: "a" },
            params,
          );
          model = { ...model, form };
          expect(startIssue(model, false, catalog), label).toBeNull();
          const sides = form.sides.map((places) =>
            places.flatMap((p) => (p.kind === "human" ? [p.player] : [])),
          );
          const seated = sides.flat();
          // The latest to arrive wait past the largest format (15 places).
          expect(
            [...seated].sort((a, b) => a! - b!),
            label,
          ).toEqual(humans.slice(0, 15).map((h) => h.player));
          expect(seated.length, label).toBe(Math.min(n, 15));
          const withHumans = sides.filter((s) => s.length > 0).length;
          if (n === 1 || (turn === "together" && n <= 5))
            expect(withHumans, label).toBe(1);
          else expect(withHumans, label).toBeGreaterThan(1);
          for (const place of form.sides.flat()) {
            if (place.kind === "human") {
              expect(place.dna).toBe(firstDna(place.player!));
              continue;
            }
            expect(place.reaction, label).toBe("normal");
            expect(place.preset, label).toBe(DEFAULT_PRESETS[place.dna]);
          }
        }
      }
    }
  });

  test("against: each side's first places before any side's next", () => {
    const humans = [2, 3, 4].map((player) => ({
      player,
      dna: "square" as const,
    }));
    const form = autoForm(
      humans,
      "against",
      [{ arena: "3x3", sizes: [3, 3] }],
      cycle(),
    )!;
    expect(
      form.sides.map((s) =>
        s.map((p) => (p.kind === "human" ? p.player : "bot")),
      ),
    ).toEqual([
      [2, 4, "bot"],
      [3, "bot", "bot"],
    ]);
  });

  test("the arena kept while the humans fit it; nobody, no form", () => {
    const humans = [{ player: 2, dna: "circle" as const }];
    for (let start = 0; start < 6; start++)
      expect(
        autoForm(humans, "together", formats, cycle(start), "5x5")!.arena,
      ).toBe("5x5");
    const six = [2, 3, 4, 5, 6, 7].map((player) => ({
      player,
      dna: "circle" as const,
    }));
    expect(
      autoForm(six, "together", formats, cycle(), "3x3")!.arena,
      "six spread over the sides still fit 3x3",
    ).toBe("3x3");
    expect(
      autoForm(six, "together", formats, cycle(), "duelo-1x1")!.arena,
    ).not.toBe("duelo-1x1");
    expect(autoForm([], "together", formats, cycle())).toBeNull();
  });

  test("a bots' form (D31): any preset, every place a normal bot, DNAs spread", () => {
    const drawn = new Set<string>();
    for (let start = 0; start < 6; start++) {
      const form = botsForm(formats, cycle(start))!;
      drawn.add(form.arena);
      const model = {
        ...createRoom("abc", { name: "A", tokenHash: "a" }, params),
        form,
      };
      expect(startIssue(model, false, catalog), form.arena).toBeNull();
      const places = form.sides.flat();
      expect(
        places.every((p) => p.kind === "bot" && p.reaction === "normal"),
      ).toBe(true);
      for (const p of places)
        if (p.kind === "bot") expect(p.preset).toBe(DEFAULT_PRESETS[p.dna]);
      expect(form.sides.map((s) => s.length)).toEqual(
        formats.find((f) => f.arena === form.arena)!.sizes,
      );
      if (places.length >= 3)
        expect(new Set(places.map((p) => p.dna)).size).toBe(DNAS.length);
    }
    expect(drawn.size).toBe(formats.length);
    expect(botsForm([], cycle())).toBeNull();
  });

  test("turns and DNAs", () => {
    expect([0, 1, 2, 3].map(turnOf)).toEqual([
      "together",
      "against",
      "together",
      "against",
    ]);
    expect([2, 3, 4].map(firstDna).sort()).toEqual([...DNAS].sort());
    expect(DNAS.map(nextDna)).toEqual([DNAS[1], DNAS[2], DNAS[0]]);
  });
});

// The room ----------------------------------------------------------------------

function counter(): (n: number) => Uint8Array {
  let next = 0;
  return (n) =>
    Uint8Array.from({ length: n }, (_, i) => (i === n - 1 ? next++ : 0));
}

type Room = { host: RoomHost; timers: FakeTimers; opened: RoomBattle[] };

/** The admin (1) and Bia (2), connected; open unless `open` is false. */
function room(open = true): Room {
  const timers = new FakeTimers();
  let seed = 100;
  const list = new Rooms({
    roomParams,
    catalog,
    kits: roomKits(testParams()),
    timers,
    maxCatchUp: 40,
    seed: () => seed++,
    isoNow: () => "2026-12-04T00:00:00.000Z",
    battleParams: params,
    randomBytes: counter(),
  });
  const host = list.create("Admin", "h1");
  if (typeof host === "string") throw new Error(host);
  host.setOpen(open);
  expect(host.join("Bia", "h2")).toBe(2);
  for (const id of [1, 2]) expect(host.connect(id)).toBeNull();
  const opened: RoomBattle[] = [];
  host.onBattleOpen((battle, trainee) => {
    if (trainee === null) opened.push(battle);
  });
  return { host, timers, opened };
}

function runToEnd(
  battle: RoomBattle,
  timers: FakeTimers,
  input?: number,
): void {
  for (let i = 0; i < 100_000 && battle.status === "running"; i++) {
    if (input !== undefined && i === 100) {
      const id = battle.participantOf(input)!;
      battle.input(input, { type: "intent", id, move: "right", attack: false });
    }
    timers.advance(TICK);
  }
  expect(battle.state.ended).not.toBeNull();
}

const bia = (host: RoomHost) => host.model.players.find((p) => p.id === 2)!;

describe("the open room's own battles (D15, D18, D21)", () => {
  test("its own start, DNAs in turn, the away player back to watching", () => {
    const { host, timers, opened } = room();
    expect(host.view().autoStartMs, "a bots' battle is coming").toBe(
      startDelayMs,
    );
    timers.advance(5000);
    expect(host.command(2, { type: "setMode", mode: "play" })).toBeNull();
    const view = host.view();
    expect(view.open).toBe(true);
    expect(view.autoStartMs).toBe(startDelayMs);
    const humans = view.form.sides.flat().filter((p) => p.kind === "human");
    expect(humans).toEqual([
      { kind: "human", player: 2, dna: firstDna(2), locked: false },
    ]);
    timers.advance(startDelayMs - 1);
    expect(host.phase).toBe("waiting");
    expect(host.view().autoStartMs).toBe(1);
    timers.advance(1);
    expect(host.phase).toBe("running");
    expect(host.view().autoStartMs).toBeNull();

    // Battle 1: Bia moves once, so she stays; her next DNA comes.
    runToEnd(opened[0]!, timers, 2);
    expect(host.phase).toBe("result");
    expect(host.resultRemaining()).toBe(resultMs);
    expect(bia(host)).toMatchObject({
      mode: "play",
      dna: nextDna(firstDna(2)),
    });
    expect(
      host.view().autoStartMs,
      "while the result shows: its time and the delay (D33)",
    ).toBe(resultMs + startDelayMs);
    timers.advance(1000);
    expect(host.resultRemaining()).toBe(resultMs - 1000);
    expect(host.view().autoStartMs).toBe(resultMs - 1000 + startDelayMs);
    timers.advance(resultMs - 1000);
    expect(host.phase).toBe("waiting");
    expect(host.view().autoStartMs).toBe(startDelayMs);
    const seated = host.model.form.sides.flat().find((p) => p.kind === "human");
    expect(seated).toMatchObject({ player: 2, dna: nextDna(firstDna(2)) });

    // Battle 2: no input from Bia: back to watching, marked away.
    timers.advance(startDelayMs);
    expect(opened).toHaveLength(2);
    runToEnd(opened[1]!, timers);
    expect(bia(host)).toMatchObject({ mode: "watch", away: true });
    expect(host.view().players[1]).toMatchObject({ away: true, mode: "watch" });
    timers.advance(resultMs);
    expect(host.phase).toBe("waiting");
    expect(host.view().autoStartMs, "nobody plays: bots").toBe(startDelayMs);
    timers.advance(5000);
    // "Jogar" again clears the mark and restarts the countdown (D32).
    expect(host.command(2, { type: "setMode", mode: "play" })).toBeNull();
    expect(bia(host).away).toBeUndefined();
    expect(host.view().autoStartMs).toBe(startDelayMs);
  });

  test("Alternar DNA off keeps the pick; a pick counts for the next forms", () => {
    const { host, timers, opened } = room();
    expect(host.command(2, { type: "setMode", mode: "play" })).toBeNull();
    expect(host.command(2, { type: "alternateDna", on: false })).toBeNull();
    expect(host.view().players[1]!.alternateDna).toBe(false);
    expect(host.command(2, { type: "pickDna", dna: "circle" })).toBeNull();
    expect(bia(host).dna).toBe("circle");
    timers.advance(startDelayMs);
    expect(opened[0]!.dnas.get(2)).toBe("circle");
    runToEnd(opened[0]!, timers, 2);
    expect(bia(host).dna).toBe("circle");
    expect(host.command(2, { type: "alternateDna", on: "yes" as never })).toBe(
      "invalidForm",
    );
  });

  test("the admin's hand start counts; leaving 'Jogar' cancels the countdown", () => {
    const { host, timers, opened } = room();
    expect(host.command(2, { type: "setMode", mode: "play" })).toBeNull();
    timers.advance(5000);
    expect(host.command(1, { type: "start" })).toBeNull();
    expect(host.view().autoStartMs).toBeNull();
    runToEnd(opened[0]!, timers, 2);
    timers.advance(resultMs);
    expect(host.view().autoStartMs).toBe(startDelayMs);
    timers.advance(5000);
    expect(host.command(2, { type: "setMode", mode: "watch" })).toBeNull();
    expect(host.view().autoStartMs, "bots, from the full delay").toBe(
      startDelayMs,
    );
    timers.advance(startDelayMs);
    expect(opened).toHaveLength(2);
    expect(opened[1]!.seats.every((s) => s.player === null)).toBe(true);
  });

  test("bots' battles while nobody plays (D31); the turn counts humans' only", () => {
    const { host, timers, opened } = room();
    const arenas: string[] = [];
    for (let i = 0; i < 3; i++) {
      timers.advance(startDelayMs);
      expect(host.phase, `bots' battle ${i + 1}`).toBe("running");
      const battle = opened[i]!;
      expect(battle.seats.every((s) => s.player === null)).toBe(true);
      expect(host.view().autoStartMs).toBeNull();
      arenas.push(battle.arena);
      runToEnd(battle, timers);
      expect(host.phase).toBe("result");
      timers.advance(resultMs);
    }
    expect(host.model.battles).toBe(3);
    expect(host.model.turns ?? 0, "bots' battles keep the turn").toBe(0);
    expect(host.model.score).toEqual([]);
    expect(new Set(arenas).size, "drawn each battle").toBeGreaterThan(1);

    // Bia plays: together (the first turn), then against.
    expect(host.command(2, { type: "setMode", mode: "play" })).toBeNull();
    timers.advance(startDelayMs);
    const first = opened[3]!;
    expect(first.seats.filter((s) => s.player !== null)).toHaveLength(1);
    runToEnd(first, timers, 2);
    expect(host.model.turns).toBe(1);

    // Nobody connected: nothing starts, bots or not.
    timers.advance(resultMs);
    for (const id of [1, 2]) host.disconnect(id);
    expect(host.view().autoStartMs).toBeNull();
    timers.advance(startDelayMs * 3);
    expect(opened).toHaveLength(4);
    // A spectator alone brings the bots back.
    expect(host.connect(1)).toBeNull();
    expect(host.view().autoStartMs).toBe(startDelayMs);
  });

  test("the countdown restarts when the next battle's humans change (D32)", () => {
    const { host, timers, opened } = room();
    expect(host.join("Caio", "h3")).toBe(3);
    expect(host.connect(3)).toBeNull();
    timers.advance(10_000);
    expect(host.view().autoStartMs).toBe(startDelayMs - 10_000);
    expect(host.command(2, { type: "setMode", mode: "play" })).toBeNull();
    expect(host.view().autoStartMs, "Bia sits").toBe(startDelayMs);
    timers.advance(10_000);
    expect(host.command(3, { type: "setMode", mode: "play" })).toBeNull();
    expect(host.view().autoStartMs, "Caio sits").toBe(startDelayMs);
    timers.advance(10_000);
    host.disconnect(3);
    expect(host.view().autoStartMs, "Caio goes").toBe(startDelayMs);
    timers.advance(10_000);
    expect(host.connect(3)).toBeNull();
    expect(host.view().autoStartMs, "Caio is back").toBe(startDelayMs);
    timers.advance(10_000);
    expect(host.command(1, { type: "setMode", mode: "watch" })).toBeNull();
    expect(host.view().autoStartMs, "a spectator's change keeps the time").toBe(
      startDelayMs - 10_000,
    );
    expect(opened).toHaveLength(0);
    timers.advance(startDelayMs - 10_000);
    expect(opened).toHaveLength(1);
    expect(
      opened[0]!.seats.flatMap((s) => (s.player === null ? [] : [s.player])),
    ).toEqual([2, 3]);
  });

  test("an ordinary room: no own start, no away mark", () => {
    const { host, timers, opened } = room(false);
    expect(host.command(2, { type: "setMode", mode: "play" })).toBeNull();
    expect(host.view()).toMatchObject({ open: false, autoStartMs: null });
    timers.advance(startDelayMs * 2);
    expect(opened).toHaveLength(0);
    expect(host.command(1, { type: "start" })).toBe("humanPlaceEmpty");
  });
});
