// The session screen's order and texts (M2 combat mode spec S-1, D32; plan
// section 7.6), and its place in the URL.

import type { Badge, RoomBattleListing } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import { locationForSession, roomOf, sessionOf } from "../src/room/location.ts";
import {
  badgeCounts,
  cardBadge,
  cardGroups,
  cardLine,
  cardSides,
  rankedBadges,
  sessionTitle,
} from "../src/room/session/texts.ts";
import { openedRoomScreen, playsIn } from "../src/room/store.ts";
import { testBattle } from "./room-helpers.ts";
import { listing } from "./session-helpers.ts";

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

  it("puts the rarest badge first, then the newest, and the others after", () => {
    const { standouts, others } = cardGroups(battles);
    // One combo (#3), one triple (#5), three flawless: ties by the newest.
    expect(standouts.map((b) => b.n)).toEqual([5, 3, 4, 1]);
    expect(others.map((b) => b.n)).toEqual([6, 2]);
  });

  it("ranks a card's badges the rarest first", () => {
    const ranked = rankedBadges(battles[2]!.summary, badgeCounts(battles));
    expect(ranked.map((b) => b.kind)).toEqual(["duelistCombo", "flawless"]);
  });

  it("writes a card as plan 7.6 draws it", () => {
    const battle = listing(7, [triple]);
    expect(cardLine(battle, 20)).toBe("#7 · 1 × 1 · 1:42 · venceu A");
    expect(cardLine(battle, null)).toBe("#7 · 1 × 1 · venceu A");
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
    expect(cardBadge(triple, battle.summary)).toBe("triple kill · ■ Elias");
    expect(cardBadge(flawless, battle.summary)).toBe("sem baixas");
    expect(cardBadge({ ...combo, participant: 2 }, battle.summary)).toBe(
      "combo do duelista · ● Taro (bot)",
    );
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
