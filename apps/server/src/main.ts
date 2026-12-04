#!/usr/bin/env node
// geometrix server (plan section 7): `npm run server`. Configuration comes
// from GEO_* environment variables (config.ts).

import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseBattleParams } from "@geometrix/battle";
import { parseParams } from "@geometrix/sim";
import { startApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { realTimers } from "./loop.ts";
import { loadRoomParams } from "./room/params.ts";
import { Store } from "./persistence.ts";

const config = loadConfig(process.env);
if (config.dbFile !== ":memory:") {
  mkdirSync(dirname(config.dbFile), { recursive: true });
}
const store = new Store(config.dbFile);
const params = parseParams(JSON.parse(readFileSync(config.paramsFile, "utf8")));
const battleParams = parseBattleParams(
  JSON.parse(readFileSync(config.battleParamsFile, "utf8")),
);
// The open room's admin link (P's D14), new on each start.
const openAdminToken = randomBytes(32).toString("base64url");
const app = await startApp({
  store,
  config,
  timers: realTimers,
  params,
  battleParams,
  roomParams: loadRoomParams(config.roomParamsFile),
  clock: () => new Date().toISOString(),
  openAdminToken,
});
for (const { worldId, error } of app.recoveryFailures) {
  console.error(`world ${worldId} not hosted: ${error}`);
}
for (const problem of app.roomProblems) console.error(problem);
console.log(
  `geometrix server on http://localhost:${app.port} (db ${config.dbFile})`,
);
if (app.openRoom !== null) {
  // P's D14: the owner's link holds the admin role; only the newest works.
  console.log(
    `open mode: room "${config.openRoom!.title}", visitors at <tunnel>/?room=${app.openRoom}\n` +
      `admin link (keep it to yourself): http://localhost:${app.port}/?room=${app.openRoom}#token=${openAdminToken}`,
  );
}

let stopping = false;
const shutdown = async (signal: string) => {
  if (stopping) return;
  stopping = true;
  console.log(`${signal}: snapshotting worlds and stopping`);
  await app.close();
  store.close();
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
