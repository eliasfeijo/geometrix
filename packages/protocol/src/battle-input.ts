// The battle inputs a client sends, on the world's socket (battleInput) and on
// the room's (roomBattleInput). Apart from index.ts so that both message
// modules can import the schema.

import { z } from "zod";

const id = z.number().int().nonnegative();

const dir = z.enum(["up", "right", "down", "left"]);

/**
 * The battle commands a client may send (junction spec C-2): only those a
 * participant takes from whoever controls it, for the participant the player
 * dominates (the server checks the id). The host's own (control, join) and
 * the lab's (setGambits) never come from a client.
 */
export const battleInputCommand = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("intent"),
    id,
    move: dir.nullable(),
    attack: z.boolean(),
    bag: z.enum(["drop", "pickup"]).nullable().optional(),
  }),
  z.object({ type: z.literal("attackOnce"), id }),
  z.object({ type: z.literal("face"), id, dir }),
  z.object({ type: z.literal("drop"), id }),
  z.object({ type: z.literal("pickup"), id }),
  /** The double tap's dash (kits plan section 6); the battle refuses it when its kit is off or cooling down. */
  z.object({ type: z.literal("dodge"), id, dir }),
]);

export type BattleInputCommand = z.infer<typeof battleInputCommand>;
