// The combat mode's client messages and bodies (M2 combat mode plan section
// 6, P8, P9): what the room's socket and routes accept.

import { describe, expect, test } from "vitest";
import {
  createRoomRequest,
  parseClientMessage,
  parseRoomClientMessage,
  ROOM_PRESETS,
  roomAnswersRequest,
} from "../src/index.ts";

const parse = (body: unknown) => parseRoomClientMessage(JSON.stringify(body));

describe("room client messages", () => {
  test("accepts each kind of message", () => {
    for (const body of [
      { type: "roomCommand", ref: 1, command: { type: "start" } },
      {
        type: "roomCommand",
        ref: 2,
        command: { type: "setParams", params: { tick: {} } },
      },
      {
        type: "roomCommand",
        ref: 3,
        command: {
          type: "setForm",
          form: {
            arena: "3x3",
            sides: [
              [{ kind: "human", player: null, dna: "square", locked: false }],
              [
                {
                  kind: "bot",
                  dna: "circle",
                  preset: ROOM_PRESETS[0],
                  reaction: "easy",
                },
              ],
            ],
          },
        },
      },
      {
        type: "roomBattleInput",
        ref: 4,
        battle: 1,
        command: { type: "dodge", id: 1, dir: "up" },
      },
      { type: "roomBattlePause", ref: 5, battle: 1 },
      { type: "pong", n: 7 },
    ]) {
      expect(parse(body)).toEqual(body);
    }
  });

  test("refuses what a client may not send", () => {
    expect(parseRoomClientMessage("not json")).toBeNull();
    for (const body of [
      { type: "roomCommand", ref: 1, command: { type: "nope" } },
      {
        type: "roomCommand",
        ref: 1,
        command: { type: "setParams", params: [1] },
      },
      // The room's own commands to the battle never come from a client.
      {
        type: "roomBattleInput",
        ref: 1,
        battle: 1,
        command: { type: "control", id: 1, controller: "gambits" },
      },
      { type: "pong", n: -1 },
      // The world's messages are not the room's, nor the reverse.
      { type: "battlePause", ref: 1, battleId: 1 },
    ]) {
      expect(parse(body)).toBeNull();
    }
    expect(
      parseClientMessage(JSON.stringify({ type: "pong", n: 1 })),
    ).toBeNull();
  });

  test("a guest name is trimmed and bounded; answers are bounded", () => {
    expect(createRoomRequest.parse({ name: "  Ana " })).toEqual({
      name: "Ana",
    });
    expect(createRoomRequest.safeParse({ name: "   " }).success).toBe(false);
    expect(createRoomRequest.safeParse({ name: "a".repeat(33) }).success).toBe(
      false,
    );
    expect(
      roomAnswersRequest.safeParse({ answers: ["a".repeat(4001)] }).success,
    ).toBe(false);
  });
});
