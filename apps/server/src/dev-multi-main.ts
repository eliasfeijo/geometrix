#!/usr/bin/env node
// npm run dev:multi -- --clients K (plan section 8, F8 details): one world
// with K local players, each in its own browser tab. Development only.

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { JoinResponse } from "@geometrix/protocol";
import { parseParams } from "@geometrix/sim";
import { loadConfig } from "./config.ts";
import {
  answers,
  buildClient,
  openTab,
  post,
  ROOT,
  startServer,
  waitForServer,
} from "./dev-launch.ts";
import {
  DEV_MULTI_USAGE,
  DevMultiError,
  parseDevMultiArgs,
  playerOf,
  tabUrl,
  withOverrides,
  type DevMultiOptions,
} from "./dev-multi.ts";

let options: DevMultiOptions;
try {
  options = parseDevMultiArgs(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof DevMultiError)) throw error;
  console.error(`${error.message}\n\n${DEV_MULTI_USAGE}`);
  process.exit(2);
}

const config = loadConfig(process.env);
const port = config.port;
// The same params file the server below reads, relative to the same root;
// with --set, a copy with the overrides that only this session uses.
let paramsFile = config.paramsFile;
let rawParams: unknown = JSON.parse(
  readFileSync(new URL(paramsFile, ROOT), "utf8"),
);
if (options.set.length > 0) {
  try {
    rawParams = withOverrides(rawParams, options.set);
  } catch (error) {
    if (!(error instanceof DevMultiError)) throw error;
    fail(error.message);
  }
  paramsFile = join(
    mkdtempSync(join(tmpdir(), "geo-dev-multi-")),
    "params.json",
  );
  writeFileSync(paramsFile, JSON.stringify(rawParams));
}
const multiplier =
  options.multiplier ?? parseParams(rawParams).world.multiplier;
const base = `http://localhost:${port}`;

if (await answers(base)) {
  fail(`a server already answers on port ${port}: stop it or set GEO_PORT`);
}

if (options.build && !buildClient()) fail("the client build failed");

const server = startServer({ GEO_PARAMS: paramsFile });

try {
  await waitForServer(server, base);
  const { id: worldId } = await post<{ id: number }>(base, "/api/worlds", {
    ...(options.seed === undefined ? {} : { seed: options.seed }),
    multiplier,
    ...(options.bot ? { botTeams: [1] } : {}),
    ...(options.botDifficulty === undefined
      ? {}
      : { botDifficulty: { 1: options.botDifficulty } }),
  });
  console.log(
    `\nworld #${worldId} (×${multiplier}${
      options.bot ? `, ${options.botDifficulty ?? "hard"} bot on Orange` : ""
    })`,
  );
  for (let i = 1; i <= options.clients; i++) {
    const player = playerOf(i, options.bot);
    const joined = await post<JoinResponse>(
      base,
      `/api/worlds/${worldId}/join`,
      player,
    );
    const url = tabUrl(
      base,
      worldId,
      i,
      {
        playerId: joined.playerId,
        team: joined.team,
        name: player.name,
        token: joined.token,
      },
      options.net,
    );
    console.log(
      `${player.name} (${player.team === 0 ? "Azul" : "Laranja"}): ${url}`,
    );
    if (options.open) openTab(url);
  }
  console.log("\nCtrl+C stops the server.");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  server.kill("SIGTERM");
}

function fail(message: string): never {
  console.error(`dev:multi: ${message}`);
  process.exit(1);
}
