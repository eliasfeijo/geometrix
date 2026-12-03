// What the capture scripts share: a private game server on its own port with
// a throwaway database (it also serves the client build, the game and the
// battle lab), the client build, and a few waiting helpers. Development only.

import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";

export const ROOT = new URL("../../", import.meta.url);
const STARTUP_TIMEOUT_MS = 60_000;

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A run's id from the current time, for runs/<prefix>-<id>/. */
export function runId(): string {
  return new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
}

/** Builds the client into apps/client/dist, which the server serves. */
export function buildClient(): void {
  const build = spawnSync("npm", ["run", "build"], {
    cwd: ROOT,
    stdio: "inherit",
  });
  if (build.status !== 0) throw new Error("the client build failed");
}

export type Session = { playerId: number; team: number; token: string };
export type World = { id: number; session: Session; name: string };

export class Server {
  readonly base: string;
  private readonly child: ChildProcess;

  constructor(port: number, outDir: string) {
    this.base = `http://localhost:${port}`;
    const log = createWriteStream(`${outDir}/server.log`);
    this.child = spawn(process.execPath, ["apps/server/src/main.ts"], {
      cwd: ROOT,
      env: {
        ...process.env,
        GEO_PORT: String(port),
        GEO_DB: `${outDir}/geo.db`,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    this.child.stdout?.pipe(log);
    this.child.stderr?.pipe(log);
  }

  async ready(): Promise<void> {
    const deadline = Date.now() + STARTUP_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (this.child.exitCode !== null) {
        throw new Error("the server exited: see server.log");
      }
      try {
        if ((await fetch(`${this.base}/api/worlds`)).ok) return;
      } catch {
        // not listening yet
      }
      await sleep(250);
    }
    throw new Error("the server did not start in time");
  }

  async post<T>(path: string, body: unknown): Promise<T> {
    const response = await fetch(this.base + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error(`${path}: ${response.status} ${await response.text()}`);
    }
    return (await response.json()) as T;
  }

  /** A world with a bot on each team and a human guest on Blue. */
  async world(seed: number, multiplier: number, name: string): Promise<World> {
    const { id } = await this.post<{ id: number }>("/api/worlds", {
      seed,
      multiplier,
      botTeams: [0, 1],
    });
    const session = await this.post<Session>(`/api/worlds/${id}/join`, {
      name,
      team: 0,
    });
    return { id, session, name };
  }

  async status(worldId: number): Promise<string | undefined> {
    const list = (await (await fetch(`${this.base}/api/worlds`)).json()) as {
      id: number;
      status: string;
    }[];
    return list.find((w) => w.id === worldId)?.status;
  }

  /** The player's tab, as npm run dev:multi hands it over. */
  tab(world: World): string {
    const { session } = world;
    const fragment = new URLSearchParams({
      token: session.token,
      player: String(session.playerId),
      team: String(session.team),
      name: world.name,
    });
    return `${this.base}/?world=${world.id}&slot=${world.id}#${fragment}`;
  }

  stop(): void {
    this.child.kill();
  }
}

export async function waitUntil(
  check: () => Promise<boolean>,
  timeoutMs: number,
  stepMs = 250,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await sleep(stepMs);
  }
  return false;
}
