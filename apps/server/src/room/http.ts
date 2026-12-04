// The room's HTTP routes (M2 combat mode plan section 6, P9, P13): list the
// rooms (D53), create a
// room, whose creator is its admin, and join one by its code, each answered
// with the token the player's socket connects with (only its hash is kept);
// and the session, read from the store, so it stays open after the room
// closes (S-5): its battles and their logs, the downloaded file (the admin's,
// K-3) and the questionnaire (D28).

import { randomBytes } from "node:crypto";
import type { IncomingMessage } from "node:http";
import {
  canonicalRoomCode,
  createRoomRequest,
  joinRoomRequest,
  roomAnswersRequest,
  type CreateRoomResponse,
  type JoinRoomResponse,
  type RoomBattleRecord,
  type RoomBattlesResponse,
  type RoomHttpError,
  type RoomQuestionsResponse,
  type RoomsResponse,
  type RoomSummary,
} from "@geometrix/protocol";
import { hashToken } from "../hash.ts";
import { HttpError, parse, readJson, type Reply } from "../http-util.ts";
import type { RoomRow, Store } from "../persistence.ts";
import { isRefusal, playerByToken, type RoomPlayer } from "./model.ts";
import { visitorAddress, type JoinLimiter } from "./open.ts";
import type { Rooms } from "./rooms.ts";
import { readQuestions } from "./questions.ts";
import { sessionFile, sessionRoom } from "./session.ts";

export type RoomHttpContext = {
  rooms: Rooms;
  store: Store;
  /** The session screens' numbers (spec section 6). */
  session: RoomBattlesResponse["session"];
  /** The questionnaire's file (GEO_QUESTIONS). */
  questionsFile: string;
  /** ISO timestamp, for the answers. */
  clock: () => string;
  /**
   * The open mode (P spec section 11, D20): the open room is the only one
   * listed or reached, no room is created, and joins have caps. Null on a
   * server as before.
   */
  open: { code: string; maxPlayers: number; joins: JoinLimiter } | null;
};

function refused(status: number, error: RoomHttpError): HttpError {
  return new HttpError(status, { error });
}

function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The reply to an /api/rooms… request, or null when no room route takes it. */
export async function roomRoute(
  context: RoomHttpContext,
  req: IncomingMessage,
  url: URL,
): Promise<Reply | null> {
  const { rooms, store, open } = context;
  if (url.pathname === "/api/rooms" && req.method === "GET") {
    const all = listed(rooms, store);
    const body: RoomsResponse = {
      rooms: open === null ? all : all.filter((r) => r.code === open.code),
    };
    return { status: 200, body };
  }
  if (url.pathname === "/api/rooms" && req.method === "POST") {
    if (open !== null) throw refused(403, "openMode");
    const { name, room } = parse(createRoomRequest, await readJson(req));
    const token = newToken();
    const host = rooms.create(name, hashToken(token), room);
    if (host === "slugTaken") throw refused(409, "slugTaken");
    if (host === "invalidSlug") throw refused(400, "invalidSlug");
    if (isRefusal(host)) throw refused(400, "invalidRequest");
    const body: CreateRoomResponse = { code: host.code, token };
    return { status: 201, body };
  }
  const match = /^\/api\/rooms\/([0-9A-Za-z-]+)\/([a-z]+)(?:\/(\d+))?$/.exec(
    url.pathname,
  );
  if (match === null) return null;
  const code = canonicalRoomCode(match[1]!);
  // D20: in the open mode no other room is reached, open or closed.
  if (open !== null && code !== open.code) throw refused(404, "unknownRoom");
  const n = match[3];
  const route = `${req.method} ${match[2]!}${n === undefined ? "" : "/n"}`;
  switch (route) {
    case "POST players": {
      const { name } = parse(joinRoomRequest, await readJson(req));
      const host = rooms.find(code);
      if (host === undefined) {
        const closed = (store.room(code)?.closedAt ?? null) !== null;
        throw refused(404, closed ? "roomClosed" : "unknownRoom");
      }
      if (open !== null) {
        if (host.model.players.length >= open.maxPlayers)
          throw refused(403, "roomFull");
        if (!open.joins.take(visitorAddress(req)))
          throw refused(429, "tooManyJoins");
      }
      const token = newToken();
      const player = host.join(name, hashToken(token));
      if (isRefusal(player)) throw refused(400, "invalidRequest");
      const body: JoinRoomResponse = { token };
      return { status: 201, body };
    }
    case "GET battles": {
      const row = stored(store, code);
      const body: RoomBattlesResponse = {
        room: sessionRoom(row),
        session: context.session,
        battles: store.roomBattles(code),
      };
      return { status: 200, body };
    }
    case "GET battles/n": {
      stored(store, code);
      if (inBattle(rooms, code, url)) throw refused(409, "inBattle");
      const battle: RoomBattleRecord | undefined = store.roomBattle(
        code,
        Number(n),
      );
      if (battle === undefined) throw refused(404, "unknownBattle");
      return { status: 200, body: battle };
    }
    case "GET session": {
      const row = stored(store, code);
      if (asker(row, url).id !== row.model.admin)
        throw refused(403, "notAdmin");
      return { status: 200, body: sessionFile(store, row) };
    }
    case "GET questions": {
      stored(store, code);
      const body: RoomQuestionsResponse = {
        questions: readQuestions(context.questionsFile),
      };
      return { status: 200, body };
    }
    case "POST answers": {
      const { answers } = parse(roomAnswersRequest, await readJson(req));
      const row = stored(store, code);
      const player = asker(row, url);
      if (row.closedAt !== null) throw refused(404, "roomClosed");
      if (answers.length !== readQuestions(context.questionsFile).length)
        throw refused(400, "invalidRequest");
      store.putRoomAnswers(code, {
        player: player.id,
        name: player.name,
        at: context.clock(),
        answers,
      });
      return { status: 201, body: {} };
    }
    default:
      return null;
  }
}

/**
 * D53: the open rooms, then the closed ones that have battles to see, each
 * group the newest first.
 */
function listed(rooms: Rooms, store: Store): RoomSummary[] {
  const all = store.allRooms().map((row): RoomSummary => {
    // The live room is ahead of its stored row in who is connected.
    const host = rooms.find(row.code);
    const model = host?.model ?? row.model;
    return {
      code: row.code,
      title: model.title ?? null,
      createdAt: row.createdAt,
      closedAt: row.closedAt,
      admin: model.players.find((p) => p.id === model.admin)?.name ?? "?",
      players: model.players.length,
      connected: host?.model.players.filter((p) => p.connected).length ?? 0,
      battles: row.battles,
    };
  });
  return [
    ...all.filter((r) => r.closedAt === null),
    ...all.filter((r) => r.closedAt !== null && r.battles > 0),
  ];
}

/** The stored room, open or closed. */
function stored(store: Store, code: string): RoomRow {
  const row = store.room(code);
  if (row === undefined) throw refused(404, "unknownRoom");
  return row;
}

/** The room's player whose token the query carries. */
function asker(row: RoomRow, url: URL): RoomPlayer {
  const token = url.searchParams.get("token");
  const player =
    token === null ? undefined : playerByToken(row.model, hashToken(token));
  if (player === undefined) throw refused(401, "unauthorized");
  if (player.removed) throw refused(403, "removed");
  return player;
}

/**
 * D34: whether the asker (by the query's token, if any) is seated in the
 * room's running battle, and so opens no replay until it ends.
 */
function inBattle(rooms: Rooms, code: string, url: URL): boolean {
  const host = rooms.find(code);
  const token = url.searchParams.get("token");
  if (host === undefined || token === null || host.phase !== "running")
    return false;
  const player = host.playerOf(hashToken(token));
  return player !== null && host.battle?.participantOf(player) != null;
}
