// A room's session as it is read back (M2 combat mode spec K-3, K-4, S-5,
// D26, D28; plan section 6, P13), from the store alone, so a closed room's
// reads the same: the room as its session names it, the whole session as one
// file, and the questionnaire's questions.

import { readFileSync } from "node:fs";
import {
  PROTOCOL_VERSION,
  SESSION_FORMAT,
  type RoomSessionFile,
  type RoomSessionRoom,
} from "@geometrix/protocol";
import type { RoomRow, Store } from "../persistence.ts";

export function sessionRoom(row: RoomRow): RoomSessionRoom {
  return {
    code: row.code,
    title: row.model.title ?? null,
    createdAt: row.createdAt,
    closedAt: row.closedAt,
    players: row.model.players.map(({ id, name }) => ({ id, name })),
    score: row.model.score,
  };
}

/** The downloaded session: every battle with its log, and the answers. */
export function sessionFile(store: Store, row: RoomRow): RoomSessionFile {
  return {
    format: SESSION_FORMAT,
    protocol: PROTOCOL_VERSION,
    room: sessionRoom(row),
    battles: store
      .roomBattles(row.code)
      .map(({ n }) => store.roomBattle(row.code, n)!),
    answers: store.roomAnswers(row.code),
  };
}

/**
 * The questionnaire's questions, one per non-blank line of the file (D28),
 * read each time, so they can be written while the server runs; none when
 * there is no file.
 */
export function readQuestions(file: string): string[] {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}
