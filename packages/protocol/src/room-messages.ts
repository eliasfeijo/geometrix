// What a client sends to the combat mode's room, checked structurally with
// zod (M2 combat mode plan section 6, P8, P9): the messages of /ws/room and
// the bodies of /api/rooms…. Whether a command makes sense in the room is the
// server's. The room's types and the server's messages are in room.ts.

import { z } from "zod";
import { battleInputCommand } from "./battle-input.ts";
import {
  ROOM_PRESETS,
  ROOM_SLUG_MAX,
  ROOM_TITLE_MAX,
  type RoomCommand,
} from "./room.ts";

const id = z.number().int().nonnegative();
const ref = z.number().int().nonnegative();
const index = z.number().int().nonnegative();
const dna = z.enum(["square", "triangle", "circle"]);

/**
 * The form's shape, with bounds far above the battle's limits just to bound
 * the message; the room checks the limits and the arena.
 */
const place = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("human"),
    /** Ignored: seats are the room's. */
    player: id.nullable(),
    dna,
    locked: z.boolean(),
  }),
  z.object({
    kind: z.literal("bot"),
    dna,
    preset: z.enum(ROOM_PRESETS),
    reaction: z.enum(["easy", "normal", "hard"]),
  }),
]);

const form = z.object({
  sides: z.array(z.array(place).max(100)).max(100),
  arena: z.string().max(100),
});

export const roomCommand = z.discriminatedUnion("type", [
  z.object({ type: z.literal("setMode"), mode: z.enum(["play", "watch"]) }),
  z.object({ type: z.literal("pickDna"), dna }),
  z.object({ type: z.literal("train"), dna, botDna: dna }),
  z.object({ type: z.literal("stopTraining") }),
  z.object({ type: z.literal("setForm"), form }),
  z.object({
    type: z.literal("seat"),
    player: id,
    side: index,
    place: index,
  }),
  z.object({ type: z.literal("free"), side: index, place: index }),
  z.object({
    type: z.literal("lock"),
    side: index,
    place: index,
    dna: dna.nullable(),
  }),
  z.object({
    type: z.literal("setParams"),
    params: z.record(z.string(), z.unknown()),
  }),
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("stop") }),
  z.object({ type: z.literal("clearScore") }),
  z.object({ type: z.literal("passAdmin"), to: id }),
  z.object({ type: z.literal("kick"), player: id }),
  z.object({ type: z.literal("alternateDna"), on: z.boolean() }),
]);

export const roomClientMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roomCommand"), ref, command: roomCommand }),
  /** A battle input for one's seat, in the battle or the training. */
  z.object({
    type: z.literal("roomBattleInput"),
    ref,
    battle: id,
    command: battleInputCommand,
  }),
  /** P: pause or resume, after a countdown (B-6). */
  z.object({ type: z.literal("roomBattlePause"), ref, battle: id }),
  /** The answer to a ping, at once (P10). */
  z.object({ type: z.literal("pong"), n: id }),
]);

export type RoomClientMessage = z.infer<typeof roomClientMessage>;

/** The parsed message, or null when it is not a valid room client message. */
export function parseRoomClientMessage(raw: string): RoomClientMessage | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = roomClientMessage.safeParse(json);
  return result.success ? result.data : null;
}

/** A guest name, as the world's. */
const name = z.string().trim().min(1).max(32);

/**
 * POST /api/rooms: the creator's name and, for a named room, its title and
 * address (D54); without them the room gets a random code.
 */
export const createRoomRequest = z.object({
  name,
  room: z
    .object({
      title: z.string().trim().min(1).max(ROOM_TITLE_MAX),
      slug: z.string().max(ROOM_SLUG_MAX),
    })
    .optional(),
});
export type CreateRoomRequest = z.infer<typeof createRoomRequest>;

/** POST /api/rooms/<code>/players. */
export const joinRoomRequest = z.object({ name });
export type JoinRoomRequest = z.infer<typeof joinRoomRequest>;

/** POST /api/rooms/<code>/answers: one answer per question (D28). */
export const roomAnswersRequest = z.object({
  answers: z.array(z.string().max(4000)).max(100),
});
export type RoomAnswersRequest = z.infer<typeof roomAnswersRequest>;

// Compile-time check that the schema matches the room's command type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameCommands: Same<z.infer<typeof roomCommand>, RoomCommand> = true;
void sameCommands;
