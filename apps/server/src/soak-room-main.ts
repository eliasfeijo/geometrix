#!/usr/bin/env node
// npm run soak:room (M2 combat mode plan section 8, P18): rooms under load.
// See SOAK_ROOM_USAGE in soak-room.ts.

import { spawn, type ChildProcess } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type {
  CreateRoomResponse,
  JoinRoomResponse,
  RoomSessionFile,
} from "@geometrix/protocol";
import {
  battlesCsv,
  checkSession,
  formatOf,
  humanCount,
  parseSoakRoomArgs,
  passed,
  PLAYERS,
  clientBase,
  random,
  randomInput,
  report,
  rttReading,
  SOAK_ROOM_USAGE,
  soakForm,
  SoakRoomError,
  SPECTATORS,
  type ServerReading,
  type OpenReading,
  type SocketBattle,
  type SoakRoomOptions,
  type SoakRoomResult,
} from "./soak-room.ts";
import { WebSocket } from "ws";
import { SoakRoomClient } from "./soak-room-client.ts";

/** A player presses something this often, ms (plus up to as much again). */
const INPUT_MS = 200;
/** Longer than any battle: the inactivity clock ends a stalled one. */
const BATTLE_TIMEOUT_MS = 10 * 60_000;
/** Past the room's result time, which the soak waits out. */
const RESULT_TIMEOUT_MS = 2 * 60_000;
/** The join limit's window (room params open.joinsPerMinute), and a margin. */
const JOIN_WINDOW_MS = 61_000;
const STARTUP_TIMEOUT_MS = 60_000;
const ROOT = new URL("../../../", import.meta.url);

let options: SoakRoomOptions;
try {
  options = parseSoakRoomArgs(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof SoakRoomError)) throw error;
  console.error(`${error.message}\n\n${SOAK_ROOM_USAGE}`);
  process.exit(2);
}

/** The server, here; the clients may reach it another way (--via). */
const local = `http://localhost:${options.port}`;
const clientAt = clientBase(options);
const id = `soak-room-${stamp(new Date())}-s${options.seed}`;
const outDir = resolve(options.out, id);
const db =
  options.db ??
  join(mkdtempSync(join(tmpdir(), "geometrix-soak-room-")), "soak.db");
mkdirSync(outDir, { recursive: true });
const started = Date.now();

if (await answers()) {
  console.error(`soak:room: a server already answers on port ${options.port}`);
  process.exit(1);
}
const server = startServer();
process.on("SIGINT", () => {
  server.kill("SIGTERM");
  process.exit(130);
});

const readings: SocketBattle[] = [];
const battles: SoakRoomResult["battles"] = [];
const errors: string[] = [];
const rejects: Record<string, number> = {};
let drops = 0;

const ready = (await said(server, "ready", STARTUP_TIMEOUT_MS)) as {
  open: { code: string; token: string } | null;
};
const openReading: OpenReading | null = options.open
  ? { checks: [], gaps: [], drawn: [] }
  : null;
const rooms: Room[] = [];
if (openReading !== null) {
  if (ready.open === null) throw new Error("the server is not in open mode");
  rooms.push(await joinOpenRoom(ready.open, openReading));
} else {
  for (let i = 0; i < options.rooms; i++) rooms.push(await openRoom(i));
}
server.send("watch");
await said(server, "watching", STARTUP_TIMEOUT_MS);
console.log(
  `${options.rooms} rooms, ${options.battles} battles each, db ${db}, ` +
    `clients on ${clientAt.http}`,
);
await Promise.all(
  rooms.map((room) =>
    (openReading === null ? play(room) : playOpen(room, openReading)).catch(
      (error: unknown) => {
        errors.push(`room ${room.index}: ${(error as Error).message}`);
      },
    ),
  ),
);
server.send("report");
const measured = (await said(server, "reading", 30_000)) as {
  reading: ServerReading;
};
const dbMb = (size(db) + size(`${db}-wal`)) / 2 ** 20;

// The sessions, downloaded after the battles: reading a big one stalls the
// loop (F4's record), which is not a tick's lateness.
const files: RoomSessionFile[] = [];
for (const room of rooms) {
  const res = await fetch(
    `${local}/api/rooms/${room.code}/session?token=${room.adminToken}`,
  );
  if (!res.ok) {
    errors.push(`room ${room.index}: session ${res.status}`);
    continue;
  }
  files.push((await res.json()) as RoomSessionFile);
}
const sessions = files.map(checkSession);
const extensions: Record<string, number> = {};
for (const room of rooms) {
  for (const client of room.clients) {
    extensions[client.extensions] = (extensions[client.extensions] ?? 0) + 1;
    if (client.dropped !== null) drops++;
    for (const reason of client.rejects) {
      rejects[reason] = (rejects[reason] ?? 0) + 1;
    }
    client.close();
  }
}
server.send("stop");

const result: SoakRoomResult = {
  id,
  options,
  minutes: (Date.now() - started) / 60_000,
  server: measured.reading,
  readings,
  battles,
  sessions,
  dbMb,
  extensions,
  rtt: rttReading(files),
  open: openReading,
  drops,
  rejects,
  errors,
};
writeFileSync(join(outDir, "summary.md"), report(result));
writeFileSync(join(outDir, "sockets.csv"), battlesCsv(result));
console.log(`\n${report(result)}\n${outDir}`);
process.exit(passed(result) ? 0 : 1);

type Room = {
  index: number;
  code: string;
  adminToken: string;
  /**
   * The first PLAYERS play, the rest watch; the first is the admin. In the
   * open room the admin is a spectator after them, the last.
   */
  clients: SoakRoomClient[];
};

/**
 * The server's open room (P's O4): the visitors' reach checked first through
 * the clients' address, then PLAYERS and SPECTATORS join from this one
 * address, past the join limit, and the admin watches by its token.
 */
async function joinOpenRoom(
  open: { code: string; token: string },
  reading: OpenReading,
): Promise<Room> {
  const check = (name: string, ok: boolean, detail = "") => {
    reading.checks.push({ name, ok, detail });
    console.log(
      `${ok ? "ok    " : "FAILED"} ${name}${detail ? ` (${detail})` : ""}`,
    );
  };
  const at = clientAt.http;
  const send = async (path: string, body: unknown) => {
    const res = await fetch(at + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return {
      status: res.status,
      body: (await res.json()) as Record<string, unknown>,
    };
  };
  const config = (await (await fetch(`${at}/api/config`)).json()) as {
    openRoom: string | null;
  };
  check(
    "the config names the open room",
    config.openRoom === open.code,
    String(config.openRoom),
  );
  const room = await send("/api/rooms", { name: "visita" });
  check(
    "no room created",
    room.status === 403 && room.body.error === "openMode",
    String(room.status),
  );
  const world = await send("/api/worlds", {});
  check(
    "no world created",
    world.status === 403 && world.body.error === "openMode",
    String(world.status),
  );
  const listed = (await (await fetch(`${at}/api/rooms`)).json()) as {
    rooms: { code: string }[];
  };
  const codes = listed.rooms.map((r) => r.code);
  check(
    "the list has the open room alone",
    codes.length === 1 && codes[0] === open.code,
    codes.join(","),
  );
  const worldSocket = await new Promise<string>((done) => {
    const socket = new WebSocket(`${clientAt.ws}/ws`);
    socket.on("open", () => {
      socket.close();
      done("open");
    });
    socket.on("unexpected-response", (_req, res) => {
      done(String(res.statusCode));
      socket.terminate();
    });
    socket.on("error", () => done("error"));
  });
  check("the world's socket refused", worldSocket === "403", worldSocket);

  // The joins, from this one address: the limit refuses one, then waits.
  const tokens: string[] = [];
  let refusedAt: number | null = null;
  for (let i = 1; i <= PLAYERS + SPECTATORS; i++) {
    const name = `Visita ${i}`;
    let joined = await send(`/api/rooms/${open.code}/players`, { name });
    if (joined.status === 429) {
      refusedAt ??= i;
      console.log(`join ${i}: ${String(joined.body.error)}; waiting a minute`);
      await new Promise((done) => setTimeout(done, JOIN_WINDOW_MS));
      joined = await send(`/api/rooms/${open.code}/players`, { name });
    }
    if (joined.status !== 201) throw new Error(`join ${i}: ${joined.status}`);
    tokens.push(joined.body.token as string);
  }
  check(
    "the join limit per address (6 a minute)",
    refusedAt === 7,
    refusedAt === null
      ? "never refused"
      : `refused join ${refusedAt}, tooManyJoins`,
  );
  const clients: SoakRoomClient[] = [];
  for (const token of [...tokens, open.token]) {
    const socket = new SoakRoomClient({
      base: clientAt.ws,
      code: open.code,
      token,
    });
    await socket.until(() => socket.room !== null, "the welcome");
    clients.push(socket);
  }
  for (const [i, client] of clients.entries()) {
    await accepted(client, {
      type: "setMode",
      mode: i < PLAYERS ? "play" : "watch",
    });
  }
  return { index: 0, code: open.code, adminToken: open.token, clients };
}

/**
 * The open room's battles: it starts each one by itself; the soak only
 * plays and watches, and times the room's own starts.
 */
async function playOpen(room: Room, reading: OpenReading): Promise<void> {
  const admin = room.clients.at(-1)!;
  const players = room.clients.slice(0, PLAYERS);
  let waitingSince = Date.now();
  for (let n = 1; n <= options.battles; n++) {
    await admin.until(
      () => admin.battle === n || ended(admin, n),
      `the room's own battle ${n}`,
      RESULT_TIMEOUT_MS,
    );
    reading.gaps.push((Date.now() - waitingSince) / 1000);
    await Promise.all(
      room.clients.map((c) =>
        c.until(() => c.battle === n || ended(c, n), `battle ${n} opening`),
      ),
    );
    const seated = players.filter((c) => c.participant !== null).length;
    const stopInputs = pressKeys(room, n, players);
    try {
      await Promise.all(
        room.clients.map((c) =>
          c.until(() => ended(c, n), `battle ${n} result`, BATTLE_TIMEOUT_MS),
        ),
      );
    } finally {
      stopInputs();
    }
    const summary = admin.results.find((r) => r.battle === n)!.summary;
    reading.drawn.push({ n, arena: summary.arena, seated });
    record(room, n, summary.arena, summary);
    await admin.until(
      () => admin.room!.phase === "waiting",
      `back to the room after ${n}`,
      RESULT_TIMEOUT_MS,
    );
    waitingSince = Date.now();
  }
  const away = admin.room!.players.filter((p) => p.away).length;
  reading.checks.push({
    name: "nobody who pressed keys sent back to watching",
    ok: away === 0,
    detail: `${away} away`,
  });
}

async function openRoom(index: number): Promise<Room> {
  const created = await post<CreateRoomResponse>("/api/rooms", {
    name: `Sala ${index + 1} p1`,
  });
  const tokens = [created.token];
  for (let i = 2; i <= PLAYERS + SPECTATORS; i++) {
    const joined = await post<JoinRoomResponse>(
      `/api/rooms/${created.code}/players`,
      { name: `Sala ${index + 1} p${i}` },
    );
    tokens.push(joined.token);
  }
  const clients: SoakRoomClient[] = [];
  for (const token of tokens) {
    const socket = new SoakRoomClient({
      base: clientAt.ws,
      code: created.code,
      token,
    });
    await socket.until(() => socket.room !== null, "the welcome");
    clients.push(socket);
  }
  for (const [i, client] of clients.entries()) {
    await accepted(client, {
      type: "setMode",
      mode: i < PLAYERS ? "play" : "watch",
    });
  }
  return { index, code: created.code, adminToken: created.token, clients };
}

/** The room's battles, one after another. */
async function play(room: Room): Promise<void> {
  const admin = room.clients[0]!;
  for (let n = 1; n <= options.battles; n++) {
    const format = formatOf(room.index, n);
    await accepted(admin, { type: "setForm", form: soakForm(format) });
    await admin.until(
      () => admin.room!.startIssue === null,
      `battle ${n} ready to start`,
    );
    await accepted(admin, { type: "start" });
    const players = room.clients.slice(0, PLAYERS);
    await Promise.all(
      room.clients.map((c) =>
        c.until(() => c.battle === n || ended(c, n), `battle ${n} opening`),
      ),
    );
    const seated = players.filter((c) => c.participant !== null).length;
    if (!ended(admin, n) && seated !== humanCount(format.sizes)) {
      throw new Error(`battle ${n}: ${seated} players seated`);
    }
    const stopInputs = pressKeys(room, n, players);
    try {
      await Promise.all(
        room.clients.map((c) =>
          c.until(() => ended(c, n), `battle ${n} result`, BATTLE_TIMEOUT_MS),
        ),
      );
    } finally {
      stopInputs();
    }
    const summary = admin.results.find((r) => r.battle === n)!.summary;
    record(room, n, format.label, summary);
    await admin.until(
      () => admin.room!.phase === "waiting",
      `back to the room after ${n}`,
      RESULT_TIMEOUT_MS,
    );
  }
}

/** A battle's line and its sockets' readings, under `format`. */
function record(
  room: Room,
  n: number,
  format: string,
  summary: SoakRoomClient["results"][number]["summary"],
): void {
  const admin = room.clients[0]!;
  const seconds = summary.ticks / admin.room!.params.tick.ticksPerSecond;
  battles.push({
    room: room.index,
    n,
    format,
    seconds,
    winner: summary.winnerSide,
  });
  for (const [socket, client] of room.clients.entries()) {
    for (const tally of client.tallies.splice(0)) {
      readings.push({
        room: room.index,
        battle: tally.battle,
        format,
        socket,
        seconds: (tally.endedAt - tally.openedAt) / 1000,
        frames: tally.frames,
        frameBytes: tally.frameBytes,
        stateBytes: tally.stateBytes,
        // A hole in the array is a second with no frame.
        peakFrameBytes: Math.max(0, ...tally.seconds.filter(Boolean)),
        wireBytes: tally.wireBytes,
      });
    }
  }
  console.log(
    `room ${room.index + 1} #${n} ${format}: ${seconds.toFixed(1)} s, ` +
      (summary.winnerSide === null ? "draw" : `side ${summary.winnerSide} won`),
  );
}

function ended(client: SoakRoomClient, battle: number): boolean {
  return client.results.some((r) => !r.training && r.battle === battle);
}

/** Random keys from every seated player until the returned stop is called. */
function pressKeys(
  room: Room,
  battle: number,
  players: readonly SoakRoomClient[],
): () => void {
  let on = true;
  const timers = players.map((client, i) => {
    const next = random(options.seed + room.index * 1000 + battle * 100 + i);
    let timer: NodeJS.Timeout;
    const press = () => {
      if (!on) return;
      if (client.battle === battle && client.participant !== null) {
        client.input(battle, randomInput(next, client.participant));
      }
      timer = setTimeout(press, INPUT_MS + next(INPUT_MS));
    };
    timer = setTimeout(press, next(INPUT_MS));
    return () => clearTimeout(timer);
  });
  return () => {
    on = false;
    for (const stop of timers) stop();
  };
}

async function accepted(
  client: SoakRoomClient,
  command: Parameters<SoakRoomClient["command"]>[0],
): Promise<void> {
  const reason = await client.command(command);
  if (reason !== null) throw new Error(`${command.type} refused: ${reason}`);
}

function startServer(): ChildProcess {
  const log = openSync(join(outDir, "server.log"), "a");
  return spawn(process.execPath, ["apps/server/src/soak-room-server.ts"], {
    cwd: ROOT,
    env: {
      ...process.env,
      GEO_PORT: String(options.port),
      GEO_DB: db,
      ...(options.open
        ? { GEO_OPEN_ROOM: "Sala Aberta", GEO_OPEN_ADMIN: "Soak" }
        : {}),
    },
    stdio: ["ignore", log, log, "ipc"],
  });
}

/** The server's next message of a type; fails when it dies or takes long. */
function said(
  child: ChildProcess,
  type: string,
  timeoutMs: number,
): Promise<unknown> {
  return new Promise((done, failed) => {
    const timer = setTimeout(() => {
      failed(new Error(`the server did not say ${type}: see server.log`));
    }, timeoutMs);
    const exit = () => failed(new Error("the server exited: see server.log"));
    const listen = (message: unknown) => {
      if ((message as { type?: string }).type !== type) return;
      clearTimeout(timer);
      child.off("message", listen);
      child.off("exit", exit);
      done(message);
    };
    child.on("message", listen);
    child.once("exit", exit);
  });
}

async function answers(): Promise<boolean> {
  try {
    return (await fetch(`${local}/api/worlds`)).ok;
  } catch {
    return false;
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(clientAt.http + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${path}: ${res.status}`);
  return (await res.json()) as T;
}

function size(file: string): number {
  return existsSync(file) ? statSync(file).size : 0;
}

function stamp(now: Date): string {
  return now
    .toISOString()
    .replace(/\.\d+Z$/, "")
    .replace(/[-:]/g, "")
    .replace("T", "-");
}
