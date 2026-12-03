// What npm run dev:multi and npm run dev:combat share: running a server for a
// local session, talking to it and opening browser tabs. Development only.

import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { isWsl, openCommand } from "./dev-multi.ts";

/** The server can take a while to start on /mnt/c (WSL): poll, do not sleep. */
const STARTUP_TIMEOUT_MS = 60_000;
const POLL_MS = 250;

export const ROOT = new URL("../../../", import.meta.url);

export async function answers(base: string): Promise<boolean> {
  try {
    return (await fetch(`${base}/api/worlds`)).ok;
  } catch {
    return false;
  }
}

/** Whether the client build succeeded. */
export function buildClient(): boolean {
  const build = spawnSync("npm", ["run", "build"], {
    cwd: ROOT,
    stdio: "inherit",
  });
  return build.status === 0;
}

/**
 * Starts the server with `env` over the process's own; Ctrl+C stops it, and
 * the script ends with it.
 */
export function startServer(env: Record<string, string>): ChildProcess {
  const server = spawn(process.execPath, ["apps/server/src/main.ts"], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  const stop = (signal: NodeJS.Signals) => {
    if (server.exitCode === null) server.kill(signal);
  };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));
  server.on("exit", (code) => process.exit(code ?? 0));
  return server;
}

export async function waitForServer(
  child: ChildProcess,
  base: string,
): Promise<void> {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("the server exited");
    if (await answers(base)) return;
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  throw new Error(`the server did not answer on ${base}`);
}

export async function post<T>(
  base: string,
  path: string,
  body: unknown,
): Promise<T> {
  const res = await fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(`POST ${path}: ${res.status} ${json.error}`);
  return json;
}

/** Opens a tab without waiting; a missing launcher only costs a warning. */
export function openTab(url: string): void {
  const wsl = process.platform === "linux" && isWsl(procVersion());
  const how = openCommand(process.platform, wsl, url);
  if (how === null) return;
  const child = spawn(how.command, how.args, {
    stdio: "ignore",
    detached: true,
  });
  child.on("error", () =>
    console.error(`could not run ${how.command}: open the URL by hand`),
  );
  child.unref();
}

function procVersion(): string {
  try {
    return readFileSync("/proc/version", "utf8");
  } catch {
    return "";
  }
}
