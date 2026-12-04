// Wires the server together: the hosted worlds, the combat mode's rooms,
// HTTP and WebSocket.

import { canonicalRoomCode } from "@geometrix/protocol";
import { randomBytes, randomInt } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { BattleParams } from "@geometrix/battle";
import type { Params } from "@geometrix/sim";
import type { ServerConfig } from "./config.ts";
import { createHttpHandler } from "./http.ts";
import type { Timers } from "./loop.ts";
import type { Store } from "./persistence.ts";
import { PresenceTracker } from "./presence.ts";
import { arenaCatalog } from "./room/arenas.ts";
import { roomKits } from "./room/model.ts";
import { roomBattleParams, type RoomParams } from "./room/params.ts";
import { hostOpenRoom, JoinLimiter } from "./room/open.ts";
import { keepRoom, reopenRooms } from "./room/records.ts";
import { Rooms } from "./room/rooms.ts";
import { attachRoomSockets } from "./room/ws.ts";
import { Worlds } from "./worlds.ts";
import { attachWebSocket } from "./ws.ts";
import { hashToken } from "./hash.ts";

export type AppOptions = {
  store: Store;
  config: ServerConfig;
  timers: Timers;
  /** Params for new worlds. */
  params: Params;
  /** Battle params for new worlds (and for those stored without them). */
  battleParams: BattleParams;
  /** The rooms' params; their battle params go over `battleParams` (P6). */
  roomParams: RoomParams;
  /** ISO timestamp, for new worlds and the rooms' records. */
  clock: () => string;
  /** Server log for incidents (default console.log). */
  log?: (line: string) => void;
  /**
   * The open room's admin token (P's D14): a new one on each start, which
   * main.ts prints as a link. Only read with config.openRoom.
   */
  openAdminToken?: string;
};

export type App = {
  worlds: Worlds;
  rooms: Rooms;
  /** Stored rooms that reopened changed, or not at all, and why. */
  roomProblems: string[];
  /** The open room's code in the open mode (P's D14), else null. */
  openRoom: string | null;
  /** Stored worlds that could not be hosted again, and why. */
  recoveryFailures: { worldId: number; error: string }[];
  server: Server;
  /** The port it listens on (config.port, or the one picked for 0). */
  port: number;
  /** Stops the loops, snapshots the running worlds, closes the sockets. */
  close(): Promise<void>;
};

export async function startApp(options: AppOptions): Promise<App> {
  const { store, config, timers, params, battleParams, clock, log } = options;
  const presence = new PresenceTracker(timers, config);
  const worlds = new Worlds(
    store,
    config,
    timers,
    params,
    battleParams,
    presence,
  );
  const recoveryFailures = worlds.recoverAll();
  const { roomParams } = options;
  const catalog = arenaCatalog();
  const roomDefaults = roomBattleParams(battleParams, roomParams);
  const rooms = new Rooms({
    roomParams,
    catalog,
    kits: roomKits(params),
    timers,
    maxCatchUp: config.maxCatchUpBattleTicks,
    seed: () => randomInt(2 ** 32),
    isoNow: clock,
    battleParams: roomDefaults,
    randomBytes,
    stored: (code) => store.room(code) !== undefined,
    onAdd: (host) => keepRoom(store, host, clock),
  });
  const roomProblems = reopenRooms(rooms, store, roomDefaults);
  let openRoom: string | null = null;
  if (config.openRoom === null) {
    for (const host of rooms.all) host.setOpen(false);
  } else {
    if (options.openAdminToken === undefined)
      throw new Error("the open mode needs openAdminToken");
    openRoom = hostOpenRoom(rooms, config.openRoom, {
      hash: hashToken(options.openAdminToken),
    }).code;
  }
  const server = createServer(
    createHttpHandler({
      store,
      worlds,
      rooms: {
        rooms,
        store,
        session: { ...roomParams.session, badges: roomParams.badges },
        questionsFile: config.questionsFile,
        clock,
        open:
          openRoom === null
            ? null
            : {
                code: openRoom,
                maxPlayers: roomParams.open.maxPlayers,
                joins: new JoinLimiter(roomParams.open.joinsPerMinute, () =>
                  timers.now(),
                ),
              },
      },
      staticDir: config.staticDir,
      clock,
    }),
  );
  const ws = attachWebSocket({
    store,
    worlds,
    timers,
    broadcastIntervalMs: config.broadcastIntervalMs,
    viewHashEveryTicks: config.viewHashEveryTicks,
    deltaBufferMs: config.deltaBufferMs,
    chronicleWelcome: config.chronicleWelcome,
    presence,
    log,
  });
  const roomSockets = attachRoomSockets({
    rooms,
    arenas: catalog,
    defaultParams: roomDefaults,
    resultMs: roomParams.times.resultMs,
    closedRoom: (code) =>
      (store.room(canonicalRoomCode(code))?.closedAt ?? null) !== null,
    pauseCountdownMs: roomParams.pause.countdownMs,
    questionnaireAfter: roomParams.open.questionnaireAfter,
    startDelayMs: roomParams.open.startDelayMs,
    timers,
    pingMs: roomParams.times.pingMs,
    pingTimeoutMs: roomParams.times.pingTimeoutMs,
  });
  // One upgrade handler for both sockets, routed by path (P8).
  server.on("upgrade", (req, socket, head) => {
    const path = (req.url ?? "").split("?")[0];
    if (path === "/ws" && openRoom !== null) {
      // P's D20: no world in the open mode.
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    } else if (path === "/ws") ws.upgrade(req, socket, head);
    else if (path === "/ws/room") roomSockets.upgrade(req, socket, head);
    else socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
  });
  await new Promise<void>((done) => server.listen(config.port, done));
  return {
    worlds,
    rooms,
    roomProblems,
    openRoom,
    recoveryFailures,
    server,
    port: (server.address() as AddressInfo).port,
    close: async () => {
      worlds.stopAll();
      ws.close();
      roomSockets.close();
      rooms.closeAll();
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
}
