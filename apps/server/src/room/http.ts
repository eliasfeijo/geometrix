// The room's HTTP routes (M2 combat mode plan section 6, P9): create a room,
// whose creator is its admin, and join one by its code. Each answers with the
// token the player's socket connects with; only its hash is kept.

import { randomBytes } from "node:crypto";
import type { IncomingMessage } from "node:http";
import {
  createRoomRequest,
  joinRoomRequest,
  type CreateRoomResponse,
  type JoinRoomResponse,
  type RoomHttpError,
} from "@geometrix/protocol";
import { hashToken } from "../hash.ts";
import { HttpError, parse, readJson, type Reply } from "../http-util.ts";
import { isRefusal } from "./model.ts";
import type { Rooms } from "./rooms.ts";

function refused(status: number, error: RoomHttpError): HttpError {
  return new HttpError(status, { error });
}

function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The reply to an /api/rooms… request, or null when no room route takes it. */
export async function roomRoute(
  rooms: Rooms,
  req: IncomingMessage,
  path: string,
): Promise<Reply | null> {
  if (path === "/api/rooms" && req.method === "POST") {
    const { name } = parse(createRoomRequest, await readJson(req));
    const token = newToken();
    const host = rooms.create(name, hashToken(token));
    if (isRefusal(host)) throw refused(400, "invalidRequest");
    const body: CreateRoomResponse = { code: host.code, token };
    return { status: 201, body };
  }
  const players = /^\/api\/rooms\/([0-9A-Za-z]+)\/players$/.exec(path);
  if (players !== null && req.method === "POST") {
    const { name } = parse(joinRoomRequest, await readJson(req));
    const host = rooms.find(players[1]!);
    if (host === undefined) throw refused(404, "unknownRoom");
    const token = newToken();
    const player = host.join(name, hashToken(token));
    if (isRefusal(player)) throw refused(400, "invalidRequest");
    const body: JoinRoomResponse = { token };
    return { status: 201, body };
  }
  return null;
}
