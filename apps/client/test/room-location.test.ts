import { describe, expect, it } from "vitest";
import {
  adoptRoomToken,
  clearRoomToken,
  codeText,
  guestName,
  loadRoomToken,
  locationForRoom,
  roomLink,
  roomOf,
} from "../src/room/location.ts";
import type { KeyValueStore } from "../src/session.ts";

function memory(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe("the room's address (U-1)", () => {
  it("reads the code in any case and writes it back with the slot", () => {
    expect(roomOf("?room=k7q2m9xa4t3b&slot=2")).toBe("K7Q2M9XA4T3B");
    expect(roomOf("?world=3")).toBeNull();
    expect(roomOf("?room=a%20b")).toBeNull();
    expect(locationForRoom("ABC", "")).toBe("?room=ABC");
    expect(locationForRoom("ABC", "2")).toBe("?room=ABC&slot=2");
    expect(roomLink({ origin: "http://x", pathname: "/" }, "ABC")).toBe(
      "http://x/?room=ABC",
    );
    expect(codeText("K7Q2M9XA4T3B")).toBe("K7Q2 M9XA 4T3B");
  });

  it("keeps a token per room and slot (V-3)", () => {
    const storage = memory();
    expect(adoptRoomToken(storage, "1", "ABC", "#token=t1")).toBe(true);
    expect(adoptRoomToken(storage, "", "ABC", "#nothing")).toBe(false);
    expect(loadRoomToken(storage, "1", "ABC")).toBe("t1");
    expect(loadRoomToken(storage, "", "ABC")).toBeNull();
    clearRoomToken(storage, "1", "ABC");
    expect(loadRoomToken(storage, "1", "ABC")).toBeNull();
  });

  it('names a nameless guest "convidado"', () => {
    expect(guestName("  ")).toBe("convidado");
    expect(guestName(" Lia ")).toBe("Lia");
  });
});
