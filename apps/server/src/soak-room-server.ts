// The server npm run soak:room measures: main.ts's, started by the soak over
// an IPC channel, which it answers with its readings: how late each room
// battle's tick ran (from the frames the battle emits, before they are sent),
// the process's CPU, its memory and the event loop's delay. Nothing of the
// server changes for it; `watch` hooks the rooms already open.

import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { parseBattleParams } from "@geometrix/battle";
import { parseParams } from "@geometrix/sim";
import { startApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { realTimers } from "./loop.ts";
import { Store } from "./persistence.ts";
import { loadRoomParams } from "./room/params.ts";
import { Lateness, type ServerReading } from "./soak-room.ts";

const config = loadConfig(process.env);
const store = new Store(config.dbFile);
const battleParams = parseBattleParams(
  JSON.parse(readFileSync(config.battleParamsFile, "utf8")),
);
// In open mode (soak:room --open) the soak plays the open room as its admin.
const openAdminToken = randomBytes(32).toString("base64url");
const app = await startApp({
  store,
  config,
  timers: realTimers,
  params: parseParams(JSON.parse(readFileSync(config.paramsFile, "utf8"))),
  battleParams,
  roomParams: loadRoomParams(config.roomParamsFile),
  clock: () => new Date().toISOString(),
  openAdminToken,
});

const lateness = new Lateness();
const loopDelay = monitorEventLoopDelay({ resolution: 10 });
let battles = 0;
let cpuFrom = process.cpuUsage();
let wallFrom = performance.now();
let maxRss = 0;

function watch(): void {
  for (const room of app.rooms.all) {
    room.onBattleOpen((battle) => {
      // The clock starts right after the listeners of the opening.
      const openedAt = performance.now();
      const tickMs = 1000 / battle.log.params.tick.ticksPerSecond;
      battles++;
      battle.onFrame(() => {
        lateness.tick(battle.state.tick, performance.now() - openedAt, tickMs);
      });
    });
  }
  cpuFrom = process.cpuUsage();
  wallFrom = performance.now();
  loopDelay.enable();
  setInterval(() => {
    maxRss = Math.max(maxRss, process.memoryUsage.rss());
  }, 1000).unref();
}

function reading(): ServerReading {
  const cpu = process.cpuUsage(cpuFrom);
  return {
    battles,
    ...lateness.reading(),
    cpuMs: (cpu.user + cpu.system) / 1000,
    wallMs: performance.now() - wallFrom,
    loopDelayMaxMs: loopDelay.max / 1e6,
    maxRssMb: maxRss / 2 ** 20,
  };
}

process.on("message", (message) => {
  if (message === "watch") {
    watch();
    process.send!({ type: "watching" });
  } else if (message === "report") {
    process.send!({ type: "reading", reading: reading() });
  } else if (message === "stop") {
    void app.close().then(() => {
      store.close();
      process.exit(0);
    });
  }
});
process.on("disconnect", () => process.exit(0));
process.send!({
  type: "ready",
  open:
    app.openRoom === null
      ? null
      : { code: app.openRoom, token: openAdminToken },
});
