// The team stream's runtime part (M1.5 plan sections 4-6): the protocol
// version and the view deltas. Kept apart from index.ts, whose zod schemas
// would otherwise enter the client's main bundle: the client imports values
// from "@geometrix/protocol/stream" and types from "@geometrix/protocol".

export * from "./battle-delta.ts";
export * from "./delta.ts";
export * from "./room.ts";

/**
 * Version of the messages in index.ts. A client of another version reloads
 * the page (M1.5 spec D6). 1: M1, the whole state each time. 2: view deltas.
 * 3: fog of war, a filtered view with the known terrain and a welcome without
 * the map's terrain and the cores. 4: encounters and spoils in the view, the
 * team's events in the delta and its chronicle in the welcome (M2 encontro).
 * 5: the battle stubs in the view and the delta, react with pay or refuse
 * only, the battle events (M2 junction). 6: the wanderers in the view and
 * the delta (M2 junction F6). 7: the battle screen, its inputs, opening and
 * frames, the frames as deltas of the battle view (M2 junction F4). 8: the
 * follow and drop orders, the hostile intent in the delta, the bot's
 * difficulty on join and world creation, battlePause and battleHold (M2 R).
 * 9: the world's result and summary in the delta, the team's vote and the
 * teams that left it, rejectConcede and the result in the lobby (M2 E-min).
 * 10: the dodge battle input and the participants' kits in the battle view
 * and its frames (M2 kits). 11: the arcane duelist's view fields, which the
 * frames carry by value: the wind-up, the Parry attempts and the Riposte
 * window, the Shadow Step's landing and the straight charge's direction, and
 * a shot's own speed, entry and fan (M2 K+). 12: the combat mode's room, its
 * socket /ws/room and messages, its HTTP routes and the room's refusals (M2
 * V). 13: a room's title in the room, its session and the lobby's list, the
 * name and address asked for on creating one, and their refusals (M2 V). 14:
 * the open mode's room (its config field, "kick" and its close code, the
 * open mode's HTTP refusals; M2 P, spec section 11). 15: the open room's own
 * start, "Alternar DNA", the away players and the result's remaining time
 * (M2 P, D15, D18, D21, D29). 16: the removed players in the room's view and
 * the questionnaire's invite in the welcome (M2 P, D22, D23). 17: the
 * open room's start delay in the welcome and its own start counted through
 * a result (M2 P, D33).
 */
export const PROTOCOL_VERSION = 17;
