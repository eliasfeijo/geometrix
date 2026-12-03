// The room's model (M2 combat mode spec V-1..V-7, D13-D15, D19; plan section
// 4, "room flows" of section 8): players, the admin's handover on a fake
// clock, modes and places, the admin's form and commands, the start's
// refusals, the setup and the score. No sockets.

import { botName } from "@geometrix/protocol";
import {
  createBattle,
  DEFAULT_PRESETS,
  presetGambits,
} from "@geometrix/battle";
import { describe, expect, test } from "vitest";
import { arenaCatalog, drawZones } from "../src/room/arenas.ts";
import {
  clearScore,
  connect,
  createRoom,
  disconnect,
  free,
  handover,
  isRefusal,
  join,
  lock,
  passAdmin,
  pickDna,
  playerByToken,
  roomKits,
  scoreAfter,
  seat,
  seatOf,
  setForm,
  setMode,
  setParams,
  setupOf,
  startIssue,
  type ModelResult,
  type Place,
  type RoomModel,
} from "../src/room/model.ts";
import { testBattleParams, testParams } from "./helpers.ts";

const HANDOVER = 60_000;
const catalog = arenaCatalog();
const kits = roomKits(testParams());

function ok(result: ModelResult): RoomModel {
  if (isRefusal(result)) throw new Error(`refused: ${result}`);
  return result;
}

/** A room with `n` players (ids 1..n), all connected at time 0 + id. */
function room(n: number): RoomModel {
  let model = createRoom(
    "ABCDEFGHJKMN",
    { name: "Admin", tokenHash: "h1" },
    testBattleParams(),
  );
  for (let id = 2; id <= n; id++) {
    const joined = join(model, `P${id}`, `h${id}`);
    if (isRefusal(joined)) throw new Error(joined);
    model = joined.model;
  }
  for (let id = 1; id <= n; id++) model = ok(connect(model, id, id, HANDOVER));
  return model;
}

const human = (dna: Place["dna"], locked = false): Place => ({
  kind: "human",
  player: null,
  dna,
  locked,
});
const bot = (dna: Place["dna"]): Place => ({
  kind: "bot",
  dna,
  preset: "frontline",
  reaction: "easy",
});

describe("players (V-1..V-4)", () => {
  test("the creator is the admin, a spectator, not yet connected", () => {
    const model = createRoom(
      "ABCDEFGHJKMN",
      { name: "Ana", tokenHash: "t" },
      testBattleParams(),
    );
    expect(model.admin).toBe(1);
    expect(model.players).toEqual([
      expect.objectContaining({
        id: 1,
        name: "Ana",
        mode: "watch",
        connected: false,
      }),
    ]);
    expect(model.form.arena).toBe("duelo-1x1");
  });

  test("a join adds a spectator with a trimmed name; empty or long names are refused", () => {
    const model = room(1);
    const joined = join(model, "  Bia ", "hb");
    expect(isRefusal(joined)).toBe(false);
    if (isRefusal(joined)) return;
    expect(joined.player).toBe(2);
    expect(joined.model.players[1]).toMatchObject({
      name: "Bia",
      mode: "watch",
    });
    expect(join(model, "   ", "x")).toBe("invalidName");
    expect(join(model, "x".repeat(33), "x")).toBe("invalidName");
    expect(join(model, 7, "x")).toBe("invalidName");
    // The model given is not changed.
    expect(model.players).toHaveLength(1);
  });

  test("a reconnection with the token brings back role, mode and place (V-3)", () => {
    let model = room(2);
    model = ok(setMode(model, 2, "play"));
    expect(seatOf(model, 2)).toMatchObject({ side: 0, place: 0 });
    model = ok(disconnect(model, 2, 100));
    expect(model.players[1]).toMatchObject({
      connected: false,
      disconnectedAt: 100,
    });
    // The place stays theirs while away (D22).
    expect(seatOf(model, 2)).toMatchObject({ side: 0, place: 0 });
    const who = playerByToken(model, "h2");
    expect(who?.id).toBe(2);
    model = ok(connect(model, who!.id, 200, HANDOVER));
    expect(model.players[1]).toMatchObject({
      connected: true,
      connectedSince: 200,
      mode: "play",
    });
    expect(seatOf(model, 2)).toMatchObject({ side: 0, place: 0 });
    expect(playerByToken(model, "nope")).toBeUndefined();
  });

  test("the admin's role passes after the handover time to the one connected longest (V-4)", () => {
    let model = room(3);
    // Player 3 reconnects later than 2: 2 has been connected the longest.
    model = ok(disconnect(model, 3, 10));
    model = ok(connect(model, 3, 20, HANDOVER));
    model = ok(disconnect(model, 1, 1_000));
    expect(handover(model, 1_000 + HANDOVER - 1, HANDOVER).admin).toBe(1);
    expect(handover(model, 1_000 + HANDOVER, HANDOVER).admin).toBe(2);
  });

  test("with nobody connected the role waits for the next connection", () => {
    let model = room(2);
    model = ok(disconnect(model, 2, 0));
    model = ok(disconnect(model, 1, 0));
    expect(handover(model, 10 * HANDOVER, HANDOVER).admin).toBe(1);
    model = ok(connect(model, 2, 10 * HANDOVER, HANDOVER));
    expect(model.admin).toBe(2);
  });

  test("an admin back in time keeps the role", () => {
    let model = room(2);
    model = ok(disconnect(model, 1, 0));
    model = ok(connect(model, 1, HANDOVER - 1, HANDOVER));
    expect(handover(model, 5 * HANDOVER, HANDOVER).admin).toBe(1);
  });
});

describe("modes and places (V-5, D14, D15)", () => {
  test("play seats in the first free human place, side then place order; else waits", () => {
    let model = room(4);
    model = ok(setMode(model, 3, "play"));
    model = ok(setMode(model, 2, "play"));
    expect(seatOf(model, 3)).toMatchObject({ side: 0, place: 0 });
    expect(seatOf(model, 2)).toMatchObject({ side: 1, place: 0 });
    model = ok(setMode(model, 4, "play"));
    expect(seatOf(model, 4)).toBeUndefined();
    expect(model.players[3]!.mode).toBe("play");
    // Watch frees the place for the next battle, and the one waiting takes it.
    model = ok(setMode(model, 3, "watch"));
    expect(seatOf(model, 3)).toBeUndefined();
    expect(seatOf(model, 4)).toMatchObject({ side: 0, place: 0 });
  });

  test("a disconnected player waiting is not seated until back", () => {
    let model = room(3);
    model = ok(setMode(model, 2, "play"));
    model = ok(setMode(model, 3, "play"));
    model = ok(setMode(model, 1, "play"));
    model = ok(disconnect(model, 1, 5));
    model = ok(setMode(model, 2, "watch"));
    expect(seatOf(model, 1)).toBeUndefined();
    model = ok(connect(model, 1, 6, HANDOVER));
    expect(seatOf(model, 1)).toMatchObject({ side: 0, place: 0 });
  });

  test("a player picks their own place's DNA unless it is locked", () => {
    let model = room(2);
    expect(pickDna(model, 2, "circle")).toBe("notSeated");
    model = ok(setMode(model, 2, "play"));
    model = ok(pickDna(model, 2, "circle"));
    expect(seatOf(model, 2)!.at.dna).toBe("circle");
    expect(pickDna(model, 2, "hexagon")).toBe("invalidForm");
    model = ok(lock(model, 1, 0, 0, "triangle"));
    expect(seatOf(model, 2)!.at).toMatchObject({
      dna: "triangle",
      locked: true,
    });
    expect(pickDna(model, 2, "square")).toBe("dnaLocked");
    model = ok(lock(model, 1, 0, 0, null));
    model = ok(pickDna(model, 2, "square"));
    expect(seatOf(model, 2)!.at).toMatchObject({
      dna: "square",
      locked: false,
    });
  });
});

describe("the admin's form and commands (V-6, D13, D20)", () => {
  const threeByThree = {
    arena: "3x3",
    sides: [
      [human("square"), human("triangle"), bot("circle")],
      [human("circle", true), bot("square"), bot("triangle")],
    ],
  };

  test("every admin command is refused to others", () => {
    const model = room(2);
    expect(setForm(model, 2, threeByThree, catalog)).toBe("notAdmin");
    expect(seat(model, 2, 2, 0, 0)).toBe("notAdmin");
    expect(free(model, 2, 0, 0)).toBe("notAdmin");
    expect(lock(model, 2, 0, 0, "circle")).toBe("notAdmin");
    expect(setParams(model, 2, testBattleParams())).toBe("notAdmin");
    expect(clearScore(model, 2)).toBe("notAdmin");
    expect(passAdmin(model, 2, 2)).toBe("notAdmin");
  });

  test("setForm keeps the seated players whose places stay human, with their pick unless locked", () => {
    let model = room(4);
    for (const id of [2, 3, 4]) model = ok(setMode(model, id, "play"));
    // The duel: 2 at (0,0), 3 at (1,0); 4 waits.
    model = ok(pickDna(model, 2, "circle"));
    model = ok(setForm(model, 1, threeByThree, catalog));
    expect(seatOf(model, 2)).toMatchObject({ side: 0, place: 0 });
    expect(seatOf(model, 2)!.at.dna).toBe("circle");
    // (1,0) is still human but locked to circle: 3 stays, with the lock's DNA.
    expect(seatOf(model, 3)).toMatchObject({ side: 1, place: 0 });
    expect(seatOf(model, 3)!.at.dna).toBe("circle");
    // The new free place goes to whoever was waiting.
    expect(seatOf(model, 4)).toMatchObject({ side: 0, place: 1 });
    // Back to the duel with side 1 a bot: 3 loses the place and waits.
    model = ok(
      setForm(
        model,
        1,
        { arena: "duelo-1x1", sides: [[human("square")], [bot("circle")]] },
        catalog,
      ),
    );
    expect(seatOf(model, 2)).toMatchObject({ side: 0, place: 0 });
    expect(seatOf(model, 3)).toBeUndefined();
    expect(seatOf(model, 4)).toBeUndefined();
    expect(model.players.find((p) => p.id === 3)!.mode).toBe("play");
  });

  test("setForm refuses a malformed form", () => {
    const model = room(1);
    const bad = [
      null,
      { arena: "nowhere", sides: threeByThree.sides },
      { arena: "3x3", sides: [[human("square")]] },
      { arena: "3x3", sides: [[human("square")], []] },
      {
        arena: "3x3",
        sides: Array.from({ length: 5 }, () => [human("square")]),
      },
      {
        arena: "3x3",
        sides: [
          [human("square")],
          Array.from({ length: 6 }, () => bot("square")),
        ],
      },
      {
        arena: "3x3",
        sides: [[human("square")], [{ ...bot("square"), preset: "carrier" }]],
      },
      {
        arena: "3x3",
        sides: [[human("square")], [{ ...bot("square"), reaction: "godlike" }]],
      },
      {
        arena: "3x3",
        sides: [[{ kind: "human", dna: "square" }], [bot("square")]],
      },
      {
        arena: "3x3",
        sides: [[{ kind: "ghost", dna: "square" }], [bot("square")]],
      },
    ];
    for (const form of bad)
      expect(setForm(model, 1, form, catalog)).toBe("invalidForm");
  });

  test("seat moves a player into a place and makes them play; a taken place is refused", () => {
    let model = room(3);
    model = ok(seat(model, 1, 3, 1, 0));
    expect(seatOf(model, 3)).toMatchObject({ side: 1, place: 0 });
    expect(model.players[2]!.mode).toBe("play");
    expect(seat(model, 1, 2, 1, 0)).toBe("placeTaken");
    model = ok(seat(model, 1, 3, 0, 0));
    expect(seatOf(model, 3)).toMatchObject({ side: 0, place: 0 });
    expect(seat(model, 1, 9, 0, 0)).toBe("unknownPlayer");
    expect(seat(model, 1, 2, 4, 0)).toBe("noPlace");
    model = ok(
      setForm(
        model,
        1,
        { arena: "duelo-1x1", sides: [[human("square")], [bot("circle")]] },
        catalog,
      ),
    );
    expect(seat(model, 1, 2, 1, 0)).toBe("noPlace");
  });

  test("free makes the place's player a spectator; whoever waits takes it", () => {
    let model = room(4);
    for (const id of [2, 3, 4]) model = ok(setMode(model, id, "play"));
    model = ok(free(model, 1, 0, 0));
    expect(seatOf(model, 2)).toBeUndefined();
    expect(model.players[1]!.mode).toBe("watch");
    expect(seatOf(model, 4)).toMatchObject({ side: 0, place: 0 });
  });

  test("setParams takes a valid params file and refuses an invalid one (D20)", () => {
    let model = room(1);
    const base = testBattleParams();
    const params = {
      ...base,
      inactivity: { ...base.inactivity, timeoutMs: 45_000 },
    };
    model = ok(setParams(model, 1, params));
    expect(model.params.inactivity.timeoutMs).toBe(45_000);
    expect(setParams(model, 1, { ...params, extra: 1 })).toBe("invalidParams");
    expect(setParams(model, 1, "nope")).toBe("invalidParams");
  });

  test("passAdmin hands the role; clearScore empties the score", () => {
    let model = room(2);
    model = {
      ...model,
      score: [{ player: 2, battles: 1, wins: 1, kills: 0, deaths: 0 }],
    };
    model = ok(clearScore(model, 1));
    expect(model.score).toEqual([]);
    expect(passAdmin(model, 1, 7)).toBe("unknownPlayer");
    model = ok(passAdmin(model, 1, 2));
    expect(model.admin).toBe(2);
    expect(clearScore(model, 1)).toBe("notAdmin");
  });
});

describe("the start and the setup (V-7, B-1)", () => {
  test("a start is refused while a battle runs, a human place is empty or the arena does not fit", () => {
    let model = room(3);
    expect(startIssue(model, false, catalog)).toBe("humanPlaceEmpty");
    model = ok(setMode(model, 2, "play"));
    model = ok(setMode(model, 3, "play"));
    expect(startIssue(model, false, catalog)).toBeNull();
    expect(startIssue(model, true, catalog)).toBe("battleRunning");
    // A 3x3 form in the duel arena: one cell per zone.
    model = ok(
      setForm(
        model,
        1,
        {
          arena: "duelo-1x1",
          sides: [
            [human("square"), bot("circle"), bot("circle")],
            [human("square")],
          ],
        },
        catalog,
      ),
    );
    expect(startIssue(model, false, catalog)).toBe("arenaDoesNotFit");
    // Three sides in a two-zone arena.
    model = ok(
      setForm(
        model,
        1,
        {
          arena: "3x3",
          sides: [[human("square")], [human("square")], [bot("circle")]],
        },
        catalog,
      ),
    );
    expect(startIssue(model, false, catalog)).toBe("arenaDoesNotFit");
  });

  test("setupOf builds the battle of the form: names, presets, reactions, full HP, empty carry", () => {
    let model = room(3);
    model = ok(
      setForm(
        model,
        1,
        {
          arena: "3x3",
          sides: [
            [
              human("square"),
              {
                kind: "bot",
                dna: "circle",
                preset: "skirmisher",
                reaction: "hard",
              },
            ],
            [human("triangle"), bot("square")],
          ],
        },
        catalog,
      ),
    );
    model = ok(setMode(model, 2, "play"));
    model = ok(setMode(model, 3, "play"));
    const { setup, seats } = setupOf(model, 1234, kits, catalog);
    expect(setup.seed).toBe(1234);
    expect(setup.arena).toEqual(catalog.find((a) => a.name === "3x3")!.rows);
    expect(seats).toEqual([
      { side: 0, place: 0, player: 2 },
      { side: 0, place: 1, player: null },
      { side: 1, place: 0, player: 3 },
      { side: 1, place: 1, player: null },
    ]);
    const [p2, circleBot] = setup.sides[0]!;
    expect(p2).toMatchObject({
      name: "P2",
      dna: "square",
      hp: kits.square.maxHp,
      maxHp: kits.square.maxHp,
      capacity: kits.square.capacity,
      carry: { materia: 0, cristal: 0 },
      reaction: "normal",
      gambits: presetGambits(DEFAULT_PRESETS.square),
    });
    expect(circleBot).toMatchObject({
      name: botName(model.code, 0, 1),
      reaction: "hard",
      gambits: presetGambits("skirmisher"),
    });
    // The battle's participants follow the seats' order (ids 1, 2, ...).
    const state = createBattle(setup, model.params);
    expect(state.participants.map((p) => [p.id, p.side, p.name])).toEqual([
      [1, 0, "P2"],
      [2, 0, botName(model.code, 0, 1)],
      [3, 1, "P3"],
      [4, 1, botName(model.code, 1, 1)],
    ]);
  });

  test("setupOf draws the zones of three sides from the seed (D37)", () => {
    const model = ok(
      setForm(
        room(1),
        1,
        {
          arena: "tres-3x3x3",
          sides: [[bot("square")], [bot("triangle")], [bot("circle")]],
        },
        catalog,
      ),
    );
    const { rows } = catalog.find((a) => a.name === "tres-3x3x3")!;
    const arenas = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const { setup } = setupOf(model, seed, kits, catalog);
      expect(setup.arena).toEqual(drawZones(rows, 3, seed));
      expect(setup).toEqual(setupOf(model, seed, kits, catalog).setup);
      arenas.add(setup.arena.join("\n"));
      // Each side spawns in the zone the setup's rows give it.
      const state = createBattle(setup, model.params);
      const { entries } = state.arena;
      for (const p of state.participants) {
        expect(entries[p.side]!.cells).toContain(p.cell);
      }
    }
    // Every order of the three zones comes up.
    expect(arenas.size).toBe(6);
  });

  test("scoreAfter: battles, wins for the whole winning side, kills and deaths; bots count for nobody (D19)", () => {
    let model = room(3);
    const seats = [
      { side: 0, place: 0, player: 2 },
      { side: 0, place: 1, player: null },
      { side: 1, place: 0, player: 3 },
    ];
    model = scoreAfter(model, seats, {
      winnerSide: 0,
      participants: [
        { side: 0, kills: 0, deaths: 1 },
        { side: 0, kills: 1, deaths: 0 },
        { side: 1, kills: 1, deaths: 1 },
      ],
    });
    expect(model.battles).toBe(1);
    expect(model.score).toEqual([
      { player: 2, battles: 1, wins: 1, kills: 0, deaths: 1 },
      { player: 3, battles: 1, wins: 0, kills: 1, deaths: 1 },
    ]);
    // A draw gives no win.
    model = scoreAfter(model, seats, {
      winnerSide: null,
      participants: [
        { side: 0, kills: 0, deaths: 0 },
        { side: 0, kills: 0, deaths: 0 },
        { side: 1, kills: 0, deaths: 0 },
      ],
    });
    expect(model.battles).toBe(2);
    expect(model.score[0]).toEqual({
      player: 2,
      battles: 2,
      wins: 1,
      kills: 0,
      deaths: 1,
    });
  });
});
