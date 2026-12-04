// HTTP (plan section 7): create and list worlds, join one (name + team ->
// session token), export an ended one as a replay (plan section 8, F8
// details; fog spec D10), the combat mode's rooms (room/http.ts), and the
// built client as static files.

import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import {
  canonicalRoomCode,
  createWorldRequest,
  joinRequest,
  type JoinResponse,
  type Replay,
  type ServerConfigResponse,
  type WorldSummary,
} from "@geometrix/protocol";
import { hashToken, stateHash } from "./hash.ts";
import {
  HttpError,
  parse,
  readJson,
  sendJson,
  type Reply,
} from "./http-util.ts";
import type { Store } from "./persistence.ts";
import { roomRoute, type RoomHttpContext } from "./room/http.ts";
import { originOf, roomShare, SHARE_DESCRIPTION, shareTags } from "./share.ts";
import type { Worlds } from "./worlds.ts";

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

export type HttpContext = {
  store: Store;
  worlds: Worlds;
  /** The combat mode's routes (room/http.ts). */
  rooms: RoomHttpContext;
  /** Built client directory; static files are skipped if it is missing. */
  staticDir: string;
  /** ISO timestamp for new worlds. */
  clock: () => string;
};

/** P's D20: in the open mode the worlds are out of reach. */
function openMode(): HttpError {
  return new HttpError(403, { error: "openMode" });
}

export { hashToken };

type FileReply = { status: 200; file: Buffer; contentType: string };

export function createHttpHandler(context: HttpContext) {
  return (req: IncomingMessage, res: ServerResponse): void => {
    route(context, req)
      .then((reply) => {
        if ("file" in reply) {
          res.writeHead(200, { "content-type": reply.contentType });
          res.end(reply.file);
        } else {
          sendJson(res, reply.status, reply.body);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof HttpError) {
          sendJson(res, error.status, error.body);
        } else {
          console.error(error);
          sendJson(res, 500, { error: "internal" });
        }
      });
  };
}

async function route(
  context: HttpContext,
  req: IncomingMessage,
): Promise<Reply | FileReply> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const path = url.pathname;
  if (path === "/api/config" && req.method === "GET") {
    const body: ServerConfigResponse = {
      multiplier: context.worlds.defaultMultiplier,
      openRoom: context.rooms.open?.code ?? null,
    };
    return { status: 200, body };
  }
  if (context.rooms.open !== null && path.startsWith("/api/worlds")) {
    // The lobby may still ask for the list: none.
    if (path === "/api/worlds" && req.method === "GET") {
      return { status: 200, body: [] };
    }
    throw openMode();
  }
  if (path === "/api/worlds" && req.method === "POST") {
    const request = parse(createWorldRequest, await readJson(req));
    const host = context.worlds.create(request, context.clock());
    return { status: 201, body: { id: host.id } };
  }
  if (path === "/api/worlds" && req.method === "GET") {
    return { status: 200, body: listWorlds(context) };
  }
  const join = /^\/api\/worlds\/(\d+)\/join$/.exec(path);
  if (join !== null && req.method === "POST") {
    const request = parse(joinRequest, await readJson(req));
    return { status: 201, body: joinWorld(context, Number(join[1]), request) };
  }
  const replay = /^\/api\/worlds\/(\d+)\/replay$/.exec(path);
  if (replay !== null && req.method === "GET") {
    return { status: 200, body: exportReplay(context, Number(replay[1])) };
  }
  const room = await roomRoute(context.rooms, req, url);
  if (room !== null) return room;
  if (path.startsWith("/api/")) throw new HttpError(404, { error: "notFound" });
  if (req.method !== "GET") throw new HttpError(405, { error: "method" });
  const file = staticFile(context.staticDir, path);
  if (file === null) throw new HttpError(404, { error: "notFound" });
  if (path === "/") {
    // P's D30: the link preview, with the room's name for a room's link.
    const html = shareTags(file.file.toString("utf8"), {
      origin: originOf(req),
      path: url.pathname + url.search,
      ...sharedRoom(context.rooms, url.searchParams.get("room")),
    });
    return { status: 200, ...file, file: Buffer.from(html, "utf8") };
  }
  return { status: 200, ...file };
}

/**
 * The preview's title and text: a room's that a visitor may reach (only the
 * open room in the open mode, D20), else the game's.
 */
function sharedRoom(
  context: RoomHttpContext,
  wanted: string | null,
): { title: string; description: string } {
  const plain = { title: "geometrix", description: SHARE_DESCRIPTION };
  if (wanted === null || wanted.length > 64) return plain;
  const code = canonicalRoomCode(wanted);
  if (context.open !== null && code !== context.open.code) return plain;
  const host = context.rooms.find(code);
  if (host === undefined || host.closed) return plain;
  // As the client's bar names it (location.ts roomName).
  const label = host.model.title ?? code;
  const name = /^sala\s/i.test(label) ? label : `Sala ${label}`;
  return roomShare(name, host.model.open === true);
}

function listWorlds(context: HttpContext): WorldSummary[] {
  return context.store.worlds().map((row) => {
    const host = context.worlds.get(row.id);
    const { durationSeconds, tickSeconds } = row.params.world;
    const status = host?.status ?? row.status;
    const result = host?.state.result ?? null;
    return {
      id: row.id,
      seed: status === "ended" ? row.seed : null,
      multiplier: row.multiplier,
      status,
      tick: host?.state.tick ?? row.tick,
      durationTicks: Math.floor(durationSeconds / tickSeconds),
      players: context.store
        .players(row.id)
        .map(({ id, team, name, bot }) => ({ id, team, name, bot })),
      result:
        result === null
          ? null
          : {
              how: result.how,
              winner: result.winner,
              teams: result.teams,
            },
    };
  });
}

/**
 * An ended world as a replay, in the format of geo sim's replay.json: the
 * world's seed and params rebuild its initial snapshot, then the whole log up
 * to the tick it reached. Reading the state and the log in one synchronous
 * call keeps them in step (the commands of a tick are stored with it). A
 * running world is refused (fog spec D10): its log and seed show the whole
 * world, through the fog.
 */
function exportReplay(context: HttpContext, worldId: number): Replay {
  const host = context.worlds.get(worldId);
  const row = context.store.world(worldId);
  if (host === undefined || row === undefined) {
    throw new HttpError(404, { error: "unknownWorld" });
  }
  if (host.status !== "ended") {
    throw new HttpError(409, { error: "worldRunning" });
  }
  return {
    simVersion: row.simVersion,
    seed: row.seed,
    params: row.params,
    ticks: host.state.tick,
    finalHash: stateHash(host.state),
    commands: context.store.commandsFrom(worldId, 0),
  };
}

function joinWorld(
  context: HttpContext,
  worldId: number,
  request: { name: string; team: number },
): JoinResponse {
  const host = context.worlds.get(worldId);
  if (host === undefined) throw new HttpError(404, { error: "unknownWorld" });
  const token = randomBytes(32).toString("base64url");
  // The player row and the queued join stand or fall together.
  const playerId = context.store.transaction(() => {
    const id = context.store.addPlayer({
      worldId,
      team: request.team,
      name: request.name,
      tokenHash: hashToken(token),
      bot: false,
    });
    const refusal = host.submit(id, {
      type: "join",
      team: request.team,
      bot: false,
    });
    if (refusal !== null) throw new HttpError(409, { error: refusal });
    return id;
  });
  return { playerId, team: request.team, token };
}

/**
 * Short paths of the client's pages: the game at "/", the battle lab
 * (M2 laboratório, plan section 13) at "/lab".
 */
const PAGES: Record<string, string> = { "/": "index.html", "/lab": "lab.html" };

/** The file for `path` under `dir` (a page for its short path), or null. */
function staticFile(
  dir: string,
  path: string,
): { file: Buffer; contentType: string } | null {
  if (!existsSync(dir)) return null;
  const root = resolve(dir);
  const file = resolve(join(root, PAGES[path] ?? path));
  if (!file.startsWith(root + sep)) return null;
  if (!existsSync(file) || !statSync(file).isFile()) return null;
  return {
    file: readFileSync(file),
    contentType: CONTENT_TYPES[extname(file)] ?? "application/octet-stream",
  };
}
