#!/usr/bin/env node
// npm run dev:combat -- --clients K (M2 combat mode plan section 8, P18): a
// combat room with K local players, each in its own browser tab. Development
// only. See DEV_COMBAT_USAGE in dev-combat.ts.

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { CreateRoomResponse, JoinRoomResponse } from "@geometrix/protocol";
import { loadConfig } from "./config.ts";
import {
  combatName,
  DEV_COMBAT_USAGE,
  DevCombatError,
  parseDevCombatArgs,
  restartCommand,
  roomTabUrl,
  sessionCommand,
  type DevCombatOptions,
} from "./dev-combat.ts";
import {
  answers,
  buildClient,
  openTab,
  post,
  ROOT,
  startServer,
  waitForServer,
} from "./dev-launch.ts";
import { loadRoomParams } from "./room/params.ts";

let options: DevCombatOptions;
try {
  options = parseDevCombatArgs(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof DevCombatError)) throw error;
  console.error(`${error.message}\n\n${DEV_COMBAT_USAGE}`);
  process.exit(2);
}

const config = loadConfig(process.env);
const base = `http://localhost:${config.port}`;
// npm runs the script at the repository's root, as the server it starts.
const roomParamsFile = options.roomParams ?? config.roomParamsFile;
try {
  loadRoomParams(resolve(fileURLToPath(ROOT), roomParamsFile));
} catch (error) {
  fail(`${roomParamsFile}: ${(error as Error).message}`);
}

if (await answers(base)) {
  fail(
    `a server already answers on port ${config.port}: stop it or set GEO_PORT`,
  );
}

if (options.build && !buildClient()) fail("the client build failed");

const server = startServer({ GEO_ROOM_PARAMS: roomParamsFile });

try {
  await waitForServer(server, base);
  const { code, token } = await post<CreateRoomResponse>(base, "/api/rooms", {
    name: combatName(1),
  });
  console.log(`\nroom ${code}: ${base}/?room=${code}`);
  for (let i = 1; i <= options.clients; i++) {
    const own =
      i === 1
        ? token
        : (
            await post<JoinRoomResponse>(base, `/api/rooms/${code}/players`, {
              name: combatName(i),
            })
          ).token;
    const url = roomTabUrl(base, code, i, own);
    console.log(`${combatName(i)}: ${url}`);
    if (options.open) openTab(url);
  }
  console.log(
    "\nTo download and verify the session (while Admin is the admin):\n  " +
      sessionCommand(base, code, token),
  );
  console.log(
    "\nCtrl+C stops the server. To start it again with this room:\n  " +
      restartCommand({
        port: config.port,
        dbFile: config.dbFile,
        roomParamsFile,
      }),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  server.kill("SIGTERM");
}

function fail(message: string): never {
  console.error(`dev:combat: ${message}`);
  process.exit(1);
}
