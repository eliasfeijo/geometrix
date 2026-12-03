import { describe, expect, test } from "vitest";
import {
  combatName,
  DevCombatError,
  parseDevCombatArgs,
  restartCommand,
  roomTabUrl,
  sessionCommand,
} from "../src/dev-combat.ts";

describe("parseDevCombatArgs", () => {
  test("defaults: three players, build and open, the config's room params", () => {
    expect(parseDevCombatArgs([])).toEqual({
      clients: 3,
      roomParams: undefined,
      build: true,
      open: true,
    });
  });

  test("reads the options", () => {
    expect(
      parseDevCombatArgs([
        "--clients",
        "5",
        "--room-params",
        "x.json",
        "--no-build",
        "--no-open",
      ]),
    ).toEqual({
      clients: 5,
      roomParams: "x.json",
      build: false,
      open: false,
    });
  });

  test.each([["--clients", "0"], ["--clients", "two"], ["--bot"]])(
    "refuses %s %s",
    (...args) => {
      expect(() => parseDevCombatArgs(args)).toThrow(DevCombatError);
    },
  );
});

test("the first player is the room's admin", () => {
  expect([1, 2, 3].map(combatName)).toEqual([
    "Admin",
    "Jogador 2",
    "Jogador 3",
  ]);
});

test("a tab carries the room and its slot, the token only in the fragment", () => {
  const url = new URL(
    roomTabUrl("http://localhost:8080", "ABCD1234EFGH", 2, "a-b_c"),
  );
  expect(url.search).toBe("?room=ABCD1234EFGH&slot=2");
  expect(url.hash).toBe("#token=a-b_c");
});

test("the session command downloads with the token and verifies the file", () => {
  expect(sessionCommand("http://localhost:8097", "CODE", "tok")).toBe(
    'curl -sf "http://localhost:8097/api/rooms/CODE/session?token=tok" ' +
      "-o session.json && npm run geo -- battle verify --log session.json",
  );
});

test("the restart command keeps the port, the database and the params", () => {
  expect(
    restartCommand({
      port: 8097,
      dbFile: "/tmp/a b/geo.db",
      roomParamsFile: "params/room.json",
    }),
  ).toBe(
    "GEO_PORT=8097 GEO_DB='/tmp/a b/geo.db' " +
      "GEO_ROOM_PARAMS=params/room.json npm run server",
  );
});
