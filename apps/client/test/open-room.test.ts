// The open room on the page (M2 friends' playtest spec D15, D21-D23): the
// countdown's text, the questionnaire's invite, the removed players, and the
// store's own-start time on the page's clock.

import { describe, expect, it } from "vitest";
import {
  botsBattle,
  inviteSetAside,
  nextBattleText,
  invites,
  present,
  setInviteAside,
} from "../src/room/open-room.ts";
import { roomName } from "../src/room/location.ts";
import { RoomStore } from "../src/room/store.ts";
import { roomView, welcome } from "./room-helpers.ts";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

describe("the open room", () => {
  it("counts down in whole seconds, up; a result's parts (D33)", () => {
    expect(nextBattleText(15_000, 0, 15_000, false)).toEqual({
      title: "Próxima batalha em 15 s",
      parts: null,
    });
    expect(nextBattleText(15_000, 14_001, 15_000, false).title).toBe(
      "Próxima batalha em 1 s",
    );
    expect(nextBattleText(15_000, 16_000, 15_000, false).title).toBe(
      "Próxima batalha em 0 s",
    );
    // A result with 30 s left, 15 s of delay after it.
    expect(nextBattleText(45_000, 0, 15_000, true)).toEqual({
      title: "Próxima batalha em 45 s",
      parts: "(placar 30 s + preparo 15 s)",
    });
    expect(nextBattleText(45_000, 30_500, 15_000, true).parts).toBe(
      "(placar 0 s + preparo 15 s)",
    );
    expect(nextBattleText(45_000, 0, null, true).parts).toBeNull();
  });

  it("tells a bots' battle by its seats (D31)", () => {
    expect(botsBattle([{ player: null }, { player: null }])).toBe(true);
    expect(botsBattle([{ player: null }, { player: 2 }])).toBe(false);
  });

  it("invites after the battles played, once, not after an answer", () => {
    const score = [{ player: 1, battles: 3, wins: 0, kills: 0, deaths: 3 }];
    const view = roomView({ score });
    expect(invites(view, 1, 3, false, false)).toBe(true);
    expect(invites(view, 1, 4, false, false)).toBe(false);
    expect(invites(view, 2, 3, false, false)).toBe(false);
    expect(invites(view, 1, null, false, false), "not the open room").toBe(
      false,
    );
    expect(invites(view, 1, 3, true, false), "answered").toBe(false);
    expect(invites(view, 1, 3, false, true), "set aside").toBe(false);
    const storage = memoryStorage();
    expect(inviteSetAside(storage, "sala-aberta", 1)).toBe(false);
    setInviteAside(storage, "sala-aberta", 1);
    expect(inviteSetAside(storage, "sala-aberta", 1)).toBe(true);
    expect(inviteSetAside(storage, "sala-aberta", 2)).toBe(false);
  });

  it("leaves the removed players out of the room's list", () => {
    const view = roomView();
    const players = view.players.map((p, i) =>
      i === 1 ? { ...p, removed: true } : p,
    );
    expect(present({ ...view, players }).map((p) => p.id)).toEqual([1]);
  });

  it("keeps the own start on the page's clock", () => {
    const store = new RoomStore();
    store.receive(welcome({ open: true, autoStartMs: 15_000 }), 1000);
    expect(store.autoStartAt.value).toBe(16_000);
    store.receive(
      { type: "roomState", room: roomView({ autoStartMs: 9000 }) },
      7000,
    );
    expect(store.autoStartAt.value).toBe(16_000);
    store.receive(
      { type: "roomState", room: roomView({ autoStartMs: null }) },
      8000,
    );
    expect(store.autoStartAt.value).toBeNull();
  });
});

describe("a room's name", () => {
  it("says Sala once", () => {
    expect(roomName("sala-aberta", "Sala Aberta")).toBe("Sala Aberta");
    expect(roomName("noite", "Noite dos amigos")).toBe("Sala Noite dos amigos");
    expect(roomName("salada", "Saladas")).toBe("Sala Saladas");
  });
});
