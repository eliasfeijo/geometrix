// A new room's name and address (D54).

import { canonicalRoomCode, isRoomSlug, roomSlug } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import { codeText, roomLabel, roomOf } from "../src/room/location.ts";
import {
  addressed,
  NEW_ROOM,
  titled,
  wantedRoom,
} from "../src/room/new-room.ts";

describe("a room's address", () => {
  it("is the name in plain lower case with hyphens", () => {
    expect(roomSlug("  Final de Sábado: 3×3! ")).toBe("final-de-sabado-3-3");
    expect(roomSlug("!!!")).toBe("");
    expect(roomSlug("a".repeat(60))).toHaveLength(48);
  });

  it("refuses what reads as a random code, or is not a slug", () => {
    expect(isRoomSlug("final-3")).toBe(true);
    expect(isRoomSlug("abcdefghjkmn")).toBe(false);
    for (const bad of ["", "-a", "a-", "a--b", "Final", "a b", "a/b"]) {
      expect(isRoomSlug(bad)).toBe(false);
    }
  });

  it("is told apart from a random code in the URL", () => {
    expect(canonicalRoomCode("k7q2m9xa4t3b")).toBe("K7Q2M9XA4T3B");
    expect(roomOf("?room=Final-De-Sabado")).toBe("final-de-sabado");
    expect(codeText("final-de-sabado")).toBe("final-de-sabado");
    expect(roomLabel("K7Q2M9XA4T3B", null)).toBe("K7Q2 M9XA 4T3B");
    expect(roomLabel("final", "Final!")).toBe("Final!");
  });

  it("follows the name until typed itself", () => {
    let room = titled(NEW_ROOM, "Final");
    expect(wantedRoom(room)).toEqual({ title: "Final", slug: "final" });
    room = addressed(room, "a Grande-");
    expect(room.slug).toBe("a-grande-");
    room = titled(room, "Outra");
    expect(wantedRoom(room)).toEqual({ title: "Outra", slug: "a-grande" });
    room = addressed(room, "");
    expect(room.slug).toBe("outra");
    expect(wantedRoom(titled(room, "  "))).toBeNull();
  });
});
