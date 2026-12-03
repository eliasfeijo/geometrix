import { roomCommand } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import {
  addPlace,
  addSide,
  allBots,
  allHumans,
  asKind,
  fittingArenas,
  humanDnaCommands,
  refit,
  removePlace,
  removeSide,
  SHORTCUTS,
  shortcutForm,
  shortcutOf,
  startReason,
  waitingPlayers,
} from "../src/room/form.ts";
import { ARENAS, roomView } from "./room-helpers.ts";

const form = roomView().form;
const shortcut = (label: string) => SHORTCUTS.find((s) => s.label === label)!;

describe("the admin's form (plan 7.3)", () => {
  it("a shortcut sets the sides, human places and its arena, and is marked", () => {
    for (const s of SHORTCUTS) {
      const next = shortcutForm(form, s);
      expect(next.sides.map((p) => p.length)).toEqual(s.sizes);
      expect(shortcutOf(next)).toBe(s);
      expect(fittingArenas(ARENAS, next).map((a) => a.name)).toContain(s.arena);
      expect(
        roomCommand.safeParse({ type: "setForm", form: next }).success,
      ).toBe(true);
    }
    // The places that were there keep their DNA.
    expect(shortcutForm(form, shortcut("3×3")).sides[0]![0]).toEqual(
      form.sides[0]![0],
    );
  });

  it('reads "livre" after a change by hand', () => {
    const duel = shortcutForm(form, shortcut("1×1"));
    expect(shortcutOf(addPlace(duel, 0))).toBeNull();
    expect(shortcutOf({ ...duel, arena: "aberta" })).toBeNull();
    const bot = asKind(duel.sides[0]![0]!, "bot");
    expect(shortcutOf({ ...duel, sides: [[bot], duel.sides[1]!] })).toBeNull();
  });

  it("keeps an arena that fits, else takes the first that does", () => {
    const duel = shortcutForm(form, shortcut("1×1"));
    expect(refit(duel, ARENAS)).toBe(duel);
    expect(refit(addPlace(duel, 0), ARENAS).arena).toBe("3x3");
    expect(refit(addSide(duel), ARENAS).arena).toBe("tres-1x1x1");
    expect(removeSide(addSide(duel), 2)).toEqual(duel);
    expect(removePlace(addPlace(duel, 1), 1, 1)).toEqual(duel);
  });

  it('"Todos bots" turns only the open human places; "Todos humanos" all (D39)', () => {
    const start = addPlace(shortcutForm(form, shortcut("3×3")), 0);
    const bots = allBots(start);
    // Elias sits in side A's first place.
    expect(bots.sides[0]![0]).toEqual(start.sides[0]![0]);
    const rest = bots.sides.flat().slice(1);
    expect(rest.every((p) => p.kind === "bot")).toBe(true);
    expect(rest.map((p) => p.dna)).toEqual(
      start.sides
        .flat()
        .slice(1)
        .map((p) => p.dna),
    );
    const humans = allHumans(bots);
    expect(humans.sides.flat().every((p) => p.kind === "human")).toBe(true);
    expect(humans.sides[0]![0]).toEqual(start.sides[0]![0]);
    for (const next of [bots, humans]) {
      expect(
        roomCommand.safeParse({ type: "setForm", form: next }).success,
      ).toBe(true);
    }
  });

  it("makes a bot with its DNA's preset at the normal difficulty", () => {
    expect(asKind(form.sides[1]![0]!, "bot")).toMatchObject({
      kind: "bot",
      dna: "triangle",
      reaction: "normal",
    });
  });

  it("sets a human place's DNA through the lock", () => {
    expect(humanDnaCommands(0, 1, "circle", true)).toEqual([
      { type: "lock", side: 0, place: 1, dna: "circle" },
    ]);
    expect(humanDnaCommands(0, 1, "circle", false)).toEqual([
      { type: "lock", side: 0, place: 1, dna: "circle" },
      { type: "lock", side: 0, place: 1, dna: null },
    ]);
  });

  it("says why the start is off, and who may be seated", () => {
    expect(startReason(roomView())).toBe(
      "Não dá para iniciar: o lado B, lugar 1, está sem jogador.",
    );
    expect(startReason(roomView({ startIssue: null }))).toBeNull();
    const view = roomView();
    view.players[1]!.mode = "play";
    expect(waitingPlayers(view).map((p) => p.name)).toEqual(["Lia"]);
  });
});
