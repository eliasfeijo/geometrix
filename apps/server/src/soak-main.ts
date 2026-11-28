#!/usr/bin/env node
// npm run soak (spec section 8 item 3): a compressed soak test of the server.
// See SOAK_USAGE in soak.ts.

import { spawn, type ChildProcess } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import Database from "better-sqlite3";
import { join, resolve } from "node:path";
import { parseReplay, type WorldSummary } from "@geometrix/protocol";
import { viewJson } from "@geometrix/protocol/stream";
import { eventsFor, SIM_VERSION, view, type SimEvent } from "@geometrix/sim";
import { stateHash } from "./hash.ts";
import { Store } from "./persistence.ts";
import { SOAK_CHRONICLE_KEEP, SoakClient } from "./soak-client.ts";
import {
  checkBattles,
  checkEnd,
  describeEnd,
  interruptions,
  parseSoakArgs,
  rebuild,
  samplesCsv,
  SOAK_USAGE,
  SoakError,
  summarize,
  type Interruption,
  type SoakOptions,
  type SoakSample,
} from "./soak.ts";

const SAMPLE_MS = 2000;
/**
 * A kill waits for a battle open in the tables (junction spec section 7):
 * battles last a few world seconds, tens of real milliseconds at ×360.
 */
const BATTLE_POLL_MS = 5;
/** A kill that finds no battle open by then goes on without one. */
const BATTLE_WAIT_MS = 60_000;
/** The server can take a while to start on /mnt/c (WSL): poll, do not sleep. */
const STARTUP_TIMEOUT_MS = 120_000;
const ROOT = new URL("../../../", import.meta.url);

let options: SoakOptions;
try {
  options = parseSoakArgs(process.argv.slice(2));
} catch (error) {
  if (!(error instanceof SoakError)) throw error;
  console.error(`${error.message}\n\n${SOAK_USAGE}`);
  process.exit(2);
}

const base = `http://localhost:${options.port}`;
const id = `soak-${stamp(new Date())}-s${options.seed}`;
const outDir = resolve(options.out, id);
const db =
  options.db ?? join(mkdtempSync(join(tmpdir(), "geometrix-soak-")), "soak.db");
mkdirSync(outDir, { recursive: true });
const serverLog = openSync(join(outDir, "server.log"), "a");
const started = Date.now();

type Event = Interruption & {
  /** World tick seen just before the stop. */
  seenTick: number;
  /** World tick right after the restart. */
  recoveredTick: number;
  exitCode: number | null;
  restartSeconds: number;
  /** Battles open in the tables when the process died (kills only). */
  openBattles: number[];
  /** The tick each of them had reached, in the same order. */
  openReached: number[];
  /** Those a client was told the server held, as it stopped (R spec D6). */
  openHeld: number[];
};

let server: ChildProcess | null = null;
process.on("SIGINT", () => {
  server?.kill("SIGTERM");
  process.exit(130);
});

if (await answers()) fail(`a server already answers on port ${options.port}`);

server = await startServer();
const { id: worldId } = await post<{ id: number }>("/api/worlds", {
  seed: options.seed,
  multiplier: options.multiplier,
  botTeams: [0, 1],
});
const durationTicks = (await world()).durationTicks;
const plan = interruptions(options.seed, options.kills, durationTicks);
log(
  `world #${worldId}: ${durationTicks} ticks at ×${options.multiplier}, ` +
    `db ${db}\nplan: ${plan.map((p) => `${p.kind}@${p.tick}`).join(", ")}`,
);
const clients = await startClients();
// Each client drops its own connection every dropEverySeconds, staggered:
// short drops that the stream buffer should resume (spec S-5).
const dropTimers = clients.map((client, i) => {
  const every = options.dropEverySeconds * 1000;
  const offset = Math.floor((every * (i + 1)) / (clients.length + 1));
  let interval: NodeJS.Timeout | undefined;
  const first = setTimeout(() => {
    client.drop();
    interval = setInterval(() => client.drop(), every);
  }, offset);
  return () => {
    clearTimeout(first);
    clearInterval(interval);
  };
});

const samples: SoakSample[] = [];
const events: Event[] = [];
let ended = false;
while (!ended) {
  await sleep(SAMPLE_MS);
  const now = await world();
  samples.push(sampleOf(now.tick));
  ended = now.status === "ended";
  const next = plan[events.length];
  if (!ended && next !== undefined && now.tick >= next.tick) {
    const event = await interrupt(next, now.tick);
    if (event !== null) events.push(event);
  }
}
const listed = (await world()).result;

for (const stop of dropTimers) stop();
const replay = parseReplay(await get(`/api/worlds/${worldId}/replay`));
const replayEvents: SimEvent[] = [];
const final = rebuild(replay, (tickEvents) => replayEvents.push(...tickEvents));
const rebuilt = stateHash(final);
const hashOk = rebuilt === replay.finalHash;
// The last send carries the last tick; give the clients a moment to get it.
const deadline = Date.now() + 15_000;
while (
  clients.some((c) => c.view?.tick !== replay.ticks) &&
  Date.now() < deadline
) {
  await sleep(100);
}
const finals = clients.map((client) => ({
  report: client.stop(),
  tick: client.view?.tick ?? null,
  same:
    client.view !== null &&
    viewJson(client.view) === viewJson(view(final, client.report.team)),
}));
server.kill("SIGTERM");
await exited(server);

// The chronicle the server kept through the crashes (M2 encontro N-2): one
// row per event and team that saw it, as the rebuilt replay emits them; and
// each client's chronicle is the server's latest entries for its team.
const store = new Store(db);
const battles = checkBattles(
  final,
  store.battles(worldId),
  (battleId) => store.battleTicks(worldId, battleId),
  replay.commands,
);
// An interruption landed before the end if the restart found the world still
// running: the rest could not happen (reported, and failed only when the
// clock ran its whole time, which leaves room for all of them).
const landed = events.filter((e) => e.recoveredTick < replay.ticks);
const missed = plan.slice(landed.length);
const killedInBattle = landed.filter((e) => e.openBattles.length > 0);
// A restart during a hold: the holds are not stored, so the battle must go on
// with the world clock (R plan P11). Only clients can be told of a hold.
const duringHold = landed.filter((e) => e.openHeld.length > 0);
const holdOk =
  options.kills === 0 || options.clients === 0 || duringHold.length > 0;
// Every battle a crash cut through went on after the restart: it ended, or
// the world's end stopped it further on.
const reachedAtEnd = new Map(
  store.battles(worldId).map((b) => [b.battleId, b.reachedTick]),
);
const cutEnded = killedInBattle.every((e) =>
  e.openBattles.every(
    (b, i) =>
      !battles.open.includes(b) || reachedAtEnd.get(b)! > e.openReached[i]!,
  ),
);
const endCheck = checkEnd(
  final,
  listed,
  clients.map((c) => c.view?.summary ?? null),
);
const interruptionsOk =
  endCheck.end?.result.how === "clock" ? missed.length === 0 : true;
const chronicleRows = store.chronicleCount(worldId);
const chronicleBytes = store.chronicleBytes(worldId);
const expectedRows = [0, 1].reduce(
  (sum, team) => sum + eventsFor(replayEvents, team).length,
  0,
);
const chronicles = finals.map(({ report: r }, i) => {
  const kept = clients[i]!.chronicle;
  const server = store.recentChronicle(worldId, r.team, kept.length);
  return {
    entries: kept.length,
    same: JSON.stringify(kept) === JSON.stringify(server),
  };
});
store.close();

const summary = summarize(samples, options.multiplier);
const recoveredOk = events.every((e) => e.recoveredTick >= e.seenTick);
const clientsOk = finals.every(
  (f, i) =>
    f.same &&
    chronicles[i]!.same &&
    f.report.hashes.mismatch === 0 &&
    f.report.errors.length === 0,
);
const chronicleOk = chronicleRows === expectedRows;
const battlesOk =
  battles.hashMismatches.length === 0 &&
  battles.resultMismatches.length === 0 &&
  cutEnded &&
  (options.kills === 0 || killedInBattle.length > 0);
const ok =
  hashOk &&
  recoveredOk &&
  battlesOk &&
  holdOk &&
  interruptionsOk &&
  endCheck.ok &&
  clientsOk &&
  chronicleOk;
writeFileSync(join(outDir, "samples.csv"), samplesCsv(samples));
writeFileSync(join(outDir, "summary.md"), report());
log(`\n${report()}\n${outDir}`);
process.exit(ok ? 0 : 1);

function report(): string {
  const mb = (v: number | null) => (v === null ? "n/a" : `${v.toFixed(1)} MB`);
  const pct = (v: number | null) =>
    v === null ? "n/a" : `${Math.round(v * 100)}%`;
  const minutes = ((Date.now() - started) / 60_000).toFixed(1);
  return [
    `# Soak ${id}`,
    "",
    `- **Result:** ${ok ? "OK" : "FAILED"}`,
    `- World #${worldId}, seed ${options.seed}, ×${options.multiplier}, ` +
      `${durationTicks} ticks, sim version ${SIM_VERSION}; ${minutes} min real`,
    `- Replay rebuilt in Node: ${hashOk ? "same hash" : "DIFFERENT hash"} ` +
      `(server ${replay.finalHash.slice(0, 16)}…, Node ${rebuilt.slice(0, 16)}…), ` +
      `${replay.commands.length} logged commands`,
    `- End: ${
      endCheck.end === null
        ? "THE REPLAY NEVER REACHES ONE"
        : describeEnd(endCheck.end, replay.params.world.multiplier)
    }`,
    `- End against the export: lobby result ${
      endCheck.lobbyOk ? "the same" : "DIFFERENT"
    }, clients' summaries ${endCheck.clientsOk ? "the same" : "DIFFERENT"}`,
    `- Interruptions (${landed.length}/${plan.length} before the end):`,
    ...missed.map(
      (p) =>
        `  - not before the end: ${p.kind === "kill" ? "kill -9" : "SIGTERM"} ` +
        `planned at tick ${p.tick}`,
    ),
    ...landed.map(
      (e) =>
        `  - ${e.kind === "kill" ? "kill -9" : "SIGTERM"} at tick ${e.seenTick} ` +
        `(exit ${e.exitCode}), back at tick ${e.recoveredTick} ` +
        `in ${e.restartSeconds.toFixed(1)} s` +
        (e.kind === "kill"
          ? e.openBattles.length > 0
            ? `, battles open: ${e.openBattles.join(", ")}`
            : ", no battle open"
          : "") +
        (e.openHeld.length > 0 ? `, held: ${e.openHeld.join(", ")}` : ""),
    ),
    `- Battles: ${battles.battles} in the tables, ${battles.ended} ended, ` +
      `${battles.open.length} stopped open by the world's end; ` +
      `${killedInBattle.length} kills cut through a battle ` +
      `(${cutEnded ? "each went on after the restart" : "ONE NEVER WENT ON"}); ` +
      `${duringHold.length} interruptions during a hold` +
      (holdOk ? "" : " (NONE LANDED IN ONE)"),
    `- Battle logs replayed: ${
      battles.hashMismatches.length === 0
        ? "every final hash the same"
        : `DIFFERENT final hash in ${battles.hashMismatches.join(", ")}`
    }; results against the world log: ${
      battles.resultMismatches.length === 0
        ? "the same"
        : `DIFFERENT in ${battles.resultMismatches.join(", ")}`
    }` +
      (battles.lateJoins.length > 0
        ? ` (${battles.lateJoins.length} ended with joins waiting: sent ` +
          "commands checked, not replayed)"
        : ""),
    `- Memory: max ${mb(summary.maxRssMb)}; per process (first → last): ` +
      summary.rssByProcess
        .map((p) => `${mb(p.firstMb)} → ${mb(p.lastMb)}`)
        .join(", "),
    `- SQLite at the end: ${mb(summary.finalDbMb)}`,
    `- Chronicle table: ${chronicleRows} rows (${(chronicleBytes / 1024).toFixed(1)} KB ` +
      `of event JSON); the rebuilt replay's events give ${expectedRows} ` +
      `(${chronicleOk ? "same" : "DIFFERENT"})`,
    `- Loop speed (share of ×${options.multiplier}): ` +
      `median ${pct(summary.medianSpeedShare)}, slowest ${pct(summary.minSpeedShare)}`,
    "",
    ...clientSections(),
    "Check it in the browser too: " +
      `\`GEO_DB=${db} GEO_PORT=${options.port} npm run server\`, then open ` +
      `${base}/?replay=${worldId}.`,
    "",
  ].join("\n");
}

function clientSections(): string[] {
  if (finals.length === 0) return [];
  const kb = (bytes: number) => `${(bytes / 1024).toFixed(2)} KB`;
  const lines = [
    `## Clients (${finals.length})`,
    "",
    `Headless WebSocket clients, ${options.clients} per team, each dropping its ` +
      `own connection every ${options.dropEverySeconds} s (staggered). Bytes per ` +
      `real second at ×${options.multiplier}: each send covers several ticks. ` +
      `Chronicle: the entries a client keeps (the browser's ${SOAK_CHRONICLE_KEEP}) ` +
      `against the server's latest for its team.`,
    "",
    "| Client | Team | Final view | Chronicle | Bytes/s, mean | Bytes/s, peak | Deltas | Drops | Resumed | Welcomes (join · reconnect · resync) | Resyncs (seq · hash) | Hashes ok · mismatched |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const [i, { report: r, same, tick }] of finals.entries()) {
    const chronicle = chronicles[i]!;
    lines.push(
      `| ${r.name} | ${r.team} | ${same ? "same as the server" : `DIFFERENT (tick ${tick})`} | ` +
        `${chronicle.same ? "same" : "DIFFERENT"}, last ${chronicle.entries} | ` +
        `${kb(r.meanBytesPerSecond)} | ${kb(r.peakBytesPerSecond)} | ${r.deltas} | ${r.drops} | ${r.resumes} | ` +
        `${r.welcomes.join} · ${r.welcomes.reconnect} · ${r.welcomes.resync} | ` +
        `${r.resyncs.seqGap} · ${r.resyncs.hashMismatch} | ${r.hashes.ok} · ${r.hashes.mismatch} |`,
    );
  }
  const errors = finals.flatMap((f) =>
    f.report.errors.map((e) => `- ${f.report.name}: ${e}`),
  );
  return [...lines, "", ...errors, ...(errors.length > 0 ? [""] : [])];
}

async function startClients(): Promise<SoakClient[]> {
  const started: SoakClient[] = [];
  for (const team of [0, 1]) {
    for (let i = 0; i < options.clients; i++) {
      const name = `soak-${team}-${i}`;
      const { token } = await post<{ token: string }>(
        `/api/worlds/${worldId}/join`,
        { name, team },
      );
      started.push(
        new SoakClient({
          base: base.replace("http", "ws"),
          token,
          name,
          team,
        }),
      );
    }
  }
  return started;
}

/** Null when the world ended while the kill waited for a battle. */
async function interrupt(
  step: Interruption,
  seenTick: number,
): Promise<Event | null> {
  if (step.kind === "kill") {
    await battleOpen();
    if ((await world()).status === "ended") return null;
  }
  const stopped = Date.now();
  const old = server!;
  const held = new Set(clients.flatMap((c) => c.held));
  old.kill(step.kind === "kill" ? "SIGKILL" : "SIGTERM");
  const exitCode = await exited(old);
  // What recovery will rebuild: the battles the last commit left open.
  const open = step.kind === "kill" ? openInTables() : [];
  const openBattles = open.map((b) => b.id);
  server = await startServer();
  const recoveredTick = (await world()).tick;
  const event = {
    ...step,
    seenTick,
    recoveredTick,
    exitCode,
    restartSeconds: (Date.now() - stopped) / 1000,
    openBattles,
    openReached: open.map((b) => b.reached),
    openHeld:
      step.kind === "kill" ? openBattles.filter((b) => held.has(b)) : [...held],
  };
  log(
    `${step.kind} at tick ${seenTick}: back at ${recoveredTick} ` +
      `in ${event.restartSeconds.toFixed(1)} s` +
      (step.kind === "kill"
        ? `, battles open: [${openBattles.join(", ")}]`
        : ""),
  );
  return event;
}

/** Waits until the tables hold an open battle, or BATTLE_WAIT_MS. */
async function battleOpen(): Promise<void> {
  const deadline = Date.now() + BATTLE_WAIT_MS;
  while (Date.now() < deadline && openInTables().length === 0) {
    await sleep(BATTLE_POLL_MS);
  }
}

/** The world's battles with no end in the tables (a read-only look). */
function openInTables(): { id: number; reached: number }[] {
  const reader = new Database(db, { readonly: true, fileMustExist: true });
  try {
    const rows = reader
      .prepare(
        `SELECT battle_id, reached_tick FROM battles
         WHERE world_id = ? AND ended_tick IS NULL ORDER BY battle_id`,
      )
      .all(worldId) as { battle_id: number; reached_tick: number }[];
    return rows.map((r) => ({ id: r.battle_id, reached: r.reached_tick }));
  } finally {
    reader.close();
  }
}

function sampleOf(tick: number): SoakSample {
  const seconds = (Date.now() - started) / 1000;
  const pid = server!.pid!;
  const previous = samples[samples.length - 1];
  return {
    seconds,
    pid,
    tick,
    rssMb: rssMb(pid),
    dbMb: (size(db) + size(`${db}-wal`)) / 2 ** 20,
    ticksPerSecond:
      previous !== undefined && previous.pid === pid
        ? (tick - previous.tick) / (seconds - previous.seconds)
        : null,
  };
}

async function startServer(): Promise<ChildProcess> {
  const child = spawn(process.execPath, ["apps/server/src/main.ts"], {
    cwd: ROOT,
    env: { ...process.env, GEO_PORT: String(options.port), GEO_DB: db },
    stdio: ["ignore", serverLog, serverLog],
  });
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) fail("the server exited while starting");
    if (await answers()) return child;
    await sleep(250);
  }
  fail(`the server did not answer on port ${options.port}`);
}

function exited(child: ChildProcess): Promise<number | null> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve(child.exitCode);
  }
  return new Promise((done) => child.once("exit", (code) => done(code)));
}

async function world(): Promise<WorldSummary> {
  const list = (await get("/api/worlds")) as WorldSummary[];
  const found = list.find((w) => w.id === worldId);
  if (found === undefined) fail(`world #${worldId} is not listed`);
  return found;
}

async function answers(): Promise<boolean> {
  try {
    return (await fetch(`${base}/api/worlds`)).ok;
  } catch {
    return false;
  }
}

async function get(path: string): Promise<unknown> {
  const res = await fetch(base + path);
  if (!res.ok) fail(`GET ${path}: ${res.status}`);
  return res.json();
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) fail(`POST ${path}: ${res.status}`);
  return (await res.json()) as T;
}

function rssMb(pid: number): number | null {
  try {
    const status = readFileSync(`/proc/${pid}/status`, "utf8");
    const kb = /VmRSS:\s+(\d+)/.exec(status)?.[1];
    return kb === undefined ? null : Number(kb) / 1024;
  } catch {
    return null;
  }
}

function size(file: string): number {
  return existsSync(file) ? statSync(file).size : 0;
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

function stamp(now: Date): string {
  return now
    .toISOString()
    .replace(/\.\d+Z$/, "")
    .replace(/[-:]/g, "")
    .replace("T", "-");
}

function log(text: string): void {
  console.log(text);
}

function fail(message: string): never {
  server?.kill("SIGTERM");
  console.error(`soak: ${message}`);
  process.exit(1);
}
