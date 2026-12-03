// A room's bots' names (combat mode D55).

import { NAMES } from "@geometrix/sim";
import { describe, expect, it } from "vitest";
import { botName } from "../src/room.ts";

describe("a bot's name", () => {
  it("is its own at every place of a room, and stays", () => {
    for (const code of ["K7Q2M9XA4T3B", "final-de-sabado", "a", "zz-9"]) {
      const names = [0, 1, 2, 3].flatMap((side) =>
        [0, 1, 2, 3, 4].map((place) => botName(code, side, place)),
      );
      expect(new Set(names).size).toBe(names.length);
      for (const n of names) expect(NAMES).toContain(n);
      expect(botName(code, 1, 2)).toBe(names[7]);
    }
  });

  it("differs between rooms", () => {
    expect(botName("final", 0, 0)).not.toBe(botName("finals", 0, 0));
  });
});
