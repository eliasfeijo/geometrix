// What the server keeps of its rooms (M2 combat mode spec K-1, K-5, D26, D31;
// plan section 6, P11): a room's model, rewritten on every change; each scored
// battle, written once at its end with the model it left; the room's closing.
// A room not closed reopens after a restart from its stored model, with every
// player disconnected and nothing running. A battle cut by the restart was
// never written, so it is simply lost (D31).

import { parseBattleParams, type BattleParams } from "@geometrix/battle";
import type { Store } from "../persistence.ts";
import type { RoomHost } from "./room.ts";
import type { Rooms } from "./rooms.ts";

/** Stores a hosted room from now on: its model, its battles and its end. */
export function keepRoom(
  store: Store,
  host: RoomHost,
  isoNow: () => string,
): void {
  const save = () => store.saveRoom(host.code, isoNow(), host.model);
  save();
  host.onChange(save);
  host.onFinished((battle) => {
    // The battle and the score it changed stand or fall together.
    store.transaction(() => {
      save();
      store.addRoomBattle(host.code, battle);
    });
  });
  host.onClose((reason) => {
    // A server shutting down leaves the room open, to reopen it (K-5).
    if (reason !== "empty") return;
    store.transaction(() => {
      save();
      store.closeRoom(host.code, isoNow());
    });
  });
}

/**
 * K-5: hosts every stored room that is not closed, with its last battle's
 * result. Stored params this version no longer takes are replaced by a new
 * room's (`defaults`). Returns what went wrong, per room.
 */
export function reopenRooms(
  rooms: Rooms,
  store: Store,
  defaults: BattleParams,
): string[] {
  const problems: string[] = [];
  for (const row of store.openRooms()) {
    try {
      const model = row.model;
      try {
        parseBattleParams(model.params);
      } catch (error) {
        model.params = structuredClone(defaults);
        problems.push(
          `room ${row.code}: its rules were reset to a new room's (${(error as Error).message})`,
        );
      }
      const last = store.roomBattles(row.code).at(-1);
      rooms.reopen(
        model,
        last === undefined
          ? null
          : { battle: last.n, training: false, summary: last.summary },
      );
    } catch (error) {
      problems.push(
        `room ${row.code} not reopened: ${(error as Error).message}`,
      );
    }
  }
  return problems;
}
