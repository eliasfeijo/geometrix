// The session screen's order and texts (M2 combat mode spec S-1, D32; plan
// section 7.6), and its place in the URL.

import type {
  Badge,
  BadgeParams,
  RoomBattleListing,
} from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import roomParams from "../../../params/room.json?raw";
import { locationForSession, roomOf, sessionOf } from "../src/room/location.ts";
import {
  badgeScore,
  cardGroups,
  cardLine,
  cardSides,
  felledBy,
  rankedBadges,
  ranking,
  sessionTitle,
} from "../src/room/session/texts.ts";
import { openedRoomScreen, playsIn } from "../src/room/store.ts";
import { testBattle } from "./room-helpers.ts";
import { listing } from "./session-helpers.ts";

const BADGES = (JSON.parse(roomParams) as { badges: BadgeParams }).badges;

const combo: Badge = { kind: "duelistCombo", participant: 1, tick: 10 };
const flawless: Badge = { kind: "flawless", side: 0, tick: 90 };
const triple: Badge = {
  kind: "multiKill",
  participant: 1,
  tick: 50,
  count: 3,
};

describe("the session screen", () => {
  const battles: RoomBattleListing[] = [
    listing(1, [flawless]),
    listing(2, []),
    listing(3, [combo, flawless]),
    listing(4, [flawless]),
    listing(5, [triple]),
    listing(6, []),
  ];

  it("orders the standouts by their best badge, then all of theirs (D56)", () => {
    const { standouts, others } = cardGroups(battles, BADGES);
    // The triple (500), the combo's battle (300), then flawless, newest first.
    expect(standouts.map((b) => b.n)).toEqual([5, 3, 4, 1]);
    expect(others.map((b) => b.n)).toEqual([6, 2]);
  });

  it("scores the badges and ranks a card's the worthiest first", () => {
    const quadra: Badge = { ...triple, kind: "multiKill", count: 4 };
    const alone: Badge = {
      kind: "oneAgainstMany",
      participant: 1,
      tick: 5,
      count: 2,
    };
    expect(
      [quadra, triple, alone, combo, flawless].map((b) =>
        badgeScore(b, BADGES),
      ),
    ).toEqual([750, 500, 400, 300, 200]);
    const ranked = rankedBadges(battles[2]!.summary, BADGES);
    expect(ranked.map((b) => b.kind)).toEqual(["duelistCombo", "flawless"]);
  });

  it("ranks players and bots by the sum of their badges' points (D56)", () => {
    const bots: Badge = { ...combo, participant: 2 };
    const ranked = ranking([...battles, listing(7, [bots])], BADGES);
    // Elias: a triple, a combo and three flawless sides; the bot: one combo.
    expect(ranked.map((r) => [r.name, r.player === null, r.total])).toEqual([
      ["Elias", false, 1400],
      ["Taro", true, 300],
    ]);
    expect(ranked[0]!.earned.map((s) => [s.battle.n, s.score])).toEqual([
      [5, 500],
      [3, 300],
      [4, 200],
      [3, 200],
      [1, 200],
    ]);
  });

  it("counts a one against many's falls after the side's last other fell", () => {
    const { summary } = listing(8, []);
    const mate = { ...summary.participants[0]!, participant: 3 };
    const foe = { ...summary.participants[1]!, participant: 4 };
    const falls = felledBy(
      {
        ...summary,
        participants: [...summary.participants, mate, foe],
        moments: [
          { kind: "kill", tick: 3, participant: 1, target: 2 },
          { kind: "kill", tick: 5, participant: 4, target: 3 },
          { kind: "kill", tick: 9, participant: 1, target: 4 },
        ],
      },
      1,
      true,
    );
    expect(falls.map((f) => [f.tick, f.victim.participant])).toEqual([[9, 4]]);
  });

  it("writes a card as plan 7.6 draws it", () => {
    const battle = listing(7, [triple]);
    expect(cardLine(battle, 20)).toBe("#7 · 1 × 1 · 1:42 · venceu A");
    expect(cardLine(battle, null)).toBe("#7 · 1 × 1 · venceu A");
    // P's D34: a battle with nobody playing says so.
    const bots = {
      ...battle,
      summary: {
        ...battle.summary,
        participants: battle.summary.participants.map((p) => ({
          ...p,
          player: null,
        })),
      },
    };
    expect(cardLine(bots, 20)).toBe("#7 · 1 × 1 · 1:42 · venceu A · só bots");
    expect(cardSides(battle.summary)).toEqual([
      {
        side: 0,
        letter: "A",
        names: [{ glyph: "■", name: "Elias", human: true }],
      },
      {
        side: 1,
        letter: "B",
        names: [{ glyph: "●", name: "Taro", human: false }],
      },
    ]);
    expect(sessionTitle("K7Q2M9XA4T3B", 12, 6)).toBe(
      "Sessão da sala K7Q2 M9XA 4T3B · 12 batalhas · 6 jogadores",
    );
  });

  it("has its place in the room's URL", () => {
    const search = locationForSession("K7Q2M9XA4T3B", "2");
    expect(roomOf(search)).toBe("K7Q2M9XA4T3B");
    expect(sessionOf(search)).toEqual({ battle: null });
    expect(sessionOf(locationForSession("K7Q2", "", 7))).toEqual({ battle: 7 });
    expect(sessionOf("?room=K7Q2")).toBeNull();
    expect(sessionOf("?room=K7Q2&session&battle=x")).toEqual({ battle: null });
  });

  it("is left by who plays in a battle that starts, only (D44)", () => {
    const screen = openedRoomScreen(testBattle().open(), 0);
    expect(playsIn(screen, 1)).toBe(true);
    expect(playsIn(screen, 2)).toBe(false);
    expect(playsIn(null, 1)).toBe(false);
  });
});
