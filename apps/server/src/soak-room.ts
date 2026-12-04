// npm run soak:room (M2 combat mode spec section 7, "a room under load" and
// "bandwidth"; plan section 8, P18): the parts that do not touch processes or
// the network, so the tests can check them. The script itself is
// soak-room-main.ts and the server it measures soak-room-server.ts.

import { parseArgs } from "node:util";
import { DEFAULT_PRESETS, DNAS, replayLog, type Dna } from "@geometrix/battle";
import type {
  BattleInputCommand,
  Place,
  RoomForm,
  RoomPreset,
  RoomSessionFile,
} from "@geometrix/protocol";
import { battleHash } from "./hash.ts";

export const SOAK_ROOM_USAGE = `usage: npm run soak:room -- [options]

Starts a real server, opens rooms on it and plays battles in all of them at
once over WebSocket: in each room 8 players, who send random inputs, and 4
spectators, on forms that mix humans and hard bots (half of them 5x5). Every
socket answers the pings. Measures in the server the ticks that ran later
than the next one was due and its CPU; in the clients the bytes per socket
per second of the 5x5 battles; and replays each room's downloaded session.
Samples and the report go to runs/soak-room-<id>/. Battles run in real time:
the default takes about 7 minutes, --battles 20 (the plan's load) about 30.

With --via, the server still runs here on --port, but the clients' HTTP and
WebSocket go to the given address instead (a tunnel to that port, M2 friends'
playtest D6a); the sessions are downloaded locally.

  --rooms <n>     rooms running at once (default 2)
  --battles <n>   battles per room (default 4)
  --seed <n>      seed of the clients' inputs (default 42)
  --port <n>      server port (default 8087)
  --db <file>     SQLite file (default: a new one in the OS temp dir)
  --out <dir>     runs directory (default runs)
  --via <url>     the clients' address, http(s)://host[:port] with no path
                  (default http://localhost:<port>)
  --open          the open playtest's room (M2 friends' playtest O4): the
                  server in open mode, one room, its own; first the
                  visitors' reach is checked through the clients' address
                  (no room, world or /ws; the list), then the clients join
                  it (the join limit per address is checked, and waited
                  out), and the room starts every battle by itself: the soak
                  sends no start and no form
`;

export type SoakRoomOptions = {
  rooms: number;
  battles: number;
  seed: number;
  port: number;
  db: string | undefined;
  out: string;
  /** The clients' origin when not the local server's (D6a). */
  via: string | undefined;
  /** The server's open room instead of rooms of the soak's (P's O4). */
  open: boolean;
};

export class SoakRoomError extends Error {}

/** Players and spectators of each room (plan P18). */
export const PLAYERS = 8;
export const SPECTATORS = 4;
/** Spec section 7: a 5x5's frames per socket (the junction's watcher budget). */
export const FRAME_BUDGET = 16 * 1024;

function integer(name: string, raw: string, min: number, max: number): number {
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new SoakRoomError(`--${name} must be an integer in ${min}..${max}`);
  }
  return value;
}

export function parseSoakRoomArgs(args: readonly string[]): SoakRoomOptions {
  let values;
  try {
    ({ values } = parseArgs({
      args: [...args],
      options: {
        rooms: { type: "string" },
        battles: { type: "string" },
        seed: { type: "string" },
        port: { type: "string" },
        db: { type: "string" },
        out: { type: "string" },
        via: { type: "string" },
        open: { type: "boolean" },
      },
      strict: true,
    }));
  } catch (error) {
    throw new SoakRoomError((error as Error).message);
  }
  const number = (
    name: "rooms" | "battles" | "seed" | "port",
    fallback: number,
    min: number,
    max: number,
  ) => {
    const raw = values[name];
    return raw === undefined ? fallback : integer(name, raw, min, max);
  };
  const open = values.open === true;
  if (open && values.rooms !== undefined && values.rooms !== "1") {
    throw new SoakRoomError("--open plays the server's one open room");
  }
  return {
    rooms: open ? 1 : number("rooms", 2, 1, 16),
    battles: number("battles", 4, 1, 1000),
    seed: number("seed", 42, 0, 2 ** 32 - 1),
    port: number("port", 8087, 1, 65_535),
    db: values.db,
    out: values.out ?? "runs",
    via: values.via === undefined ? undefined : viaOrigin(values.via),
    open,
  };
}

/** --via's address as an origin: http or https, no path, query or user. */
function viaOrigin(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SoakRoomError(`--via must be a URL: ${raw}`);
  }
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== "" ||
    url.username !== "" ||
    url.password !== ""
  ) {
    throw new SoakRoomError(
      `--via must be http(s)://host[:port] with no path: ${raw}`,
    );
  }
  return url.origin;
}

/**
 * Where the soak's clients connect: --via's address, or the local server.
 * A page on https builds wss, as the game's client does.
 */
export function clientBase(options: SoakRoomOptions): {
  http: string;
  ws: string;
} {
  const http = options.via ?? `http://localhost:${options.port}`;
  return { http, ws: http.replace(/^http/, "ws") };
}

// The battles -------------------------------------------------------------------

export type SoakFormat = { label: string; sizes: number[]; arena: string };

const FIVE: SoakFormat = { label: "5x5", sizes: [5, 5], arena: "5x5" };

/** The formats of a room's battles, in turn: every other one is a 5x5. */
export const SOAK_FORMATS: readonly SoakFormat[] = [
  FIVE,
  { label: "3x3", sizes: [3, 3], arena: "3x3" },
  FIVE,
  { label: "3x3x3", sizes: [3, 3, 3], arena: "tres-3x3x3" },
  FIVE,
  { label: "1x1", sizes: [1, 1], arena: "duelo-1x1" },
  FIVE,
  { label: "1x1x1", sizes: [1, 1, 1], arena: "tres-1x1x1" },
  FIVE,
  { label: "5x5x5", sizes: [5, 5, 5], arena: "tres-5x5x5" },
];

/**
 * The format of room `room`'s battle `n` (from 1): the rooms start on
 * different ones, so their 5x5s do not all line up.
 */
export function formatOf(room: number, n: number): SoakFormat {
  return SOAK_FORMATS[(n - 1 + room * 3) % SOAK_FORMATS.length]!;
}

/** The human places of a form: all but two bots, one in a duel, at most 8. */
export function humanCount(sizes: readonly number[]): number {
  const places = sizes.reduce((a, b) => a + b, 0);
  if (places <= 2) return 1;
  if (places <= 6) return places - 2;
  return Math.min(PLAYERS, places - 1);
}

/**
 * The format's form: humans spread over the sides (each side's first places
 * before any side's next), the rest hard bots with their DNA's preset.
 */
export function soakForm(format: SoakFormat): RoomForm {
  let humans = humanCount(format.sizes);
  const sides: Place[][] = format.sizes.map(() => []);
  for (let i = 0; i < Math.max(...format.sizes); i++) {
    for (const [side, size] of format.sizes.entries()) {
      if (i >= size) continue;
      const dna = DNAS[(side + i) % DNAS.length]!;
      if (humans > 0) {
        humans--;
        sides[side]!.push({
          kind: "human",
          player: null,
          dna,
          locked: false,
        });
      } else {
        sides[side]!.push({
          kind: "bot",
          dna,
          preset: botPreset(dna),
          reaction: "hard",
        });
      }
    }
  }
  return { sides, arena: format.arena };
}

function botPreset(dna: Dna): RoomPreset {
  return DEFAULT_PRESETS[dna] as RoomPreset;
}

/** A small LCG in [0, n), so a seed always plays the same keys. */
export function random(seed: number): (n: number) => number {
  let x = seed >>> 0;
  return (n) => {
    x = (Math.imul(x, 1_664_525) + 1_013_904_223) >>> 0;
    return (x >>> 8) % n;
  };
}

const DIRS = ["up", "right", "down", "left"] as const;

/** A player's next random input for their participant. */
export function randomInput(
  next: (n: number) => number,
  id: number,
): BattleInputCommand {
  const dir = DIRS[next(4)]!;
  const kind = next(20);
  if (kind < 2) return { type: "dodge", id, dir };
  if (kind < 5) return { type: "attackOnce", id };
  return {
    type: "intent",
    id,
    move: next(5) === 0 ? null : dir,
    attack: next(4) === 0,
  };
}

// The readings ------------------------------------------------------------------

/** What one socket got during one battle, from its opening to its result. */
export type SocketBattle = {
  room: number;
  battle: number;
  format: string;
  socket: number;
  seconds: number;
  frames: number;
  frameBytes: number;
  stateBytes: number;
  /** The most frame bytes in any second of the battle. */
  peakFrameBytes: number;
  /** Everything read from the wire, compressed (D38). */
  wireBytes: number;
};

export type Spread = { median: number; mean: number; max: number };

export function spread(values: readonly number[]): Spread {
  if (values.length === 0) return { median: 0, mean: 0, max: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  return {
    median: sorted[Math.floor(sorted.length / 2)]!,
    mean: sorted.reduce((a, b) => a + b, 0) / sorted.length,
    max: sorted.at(-1)!,
  };
}

export type Bandwidth = {
  format: string;
  readings: number;
  frames: Spread;
  states: Spread;
  peak: number;
  wire: Spread;
};

/** Bytes per socket per second, by format, over every socket and battle. */
export function bandwidth(readings: readonly SocketBattle[]): Bandwidth[] {
  const formats = [...new Set(readings.map((r) => r.format))].sort();
  return formats.map((format) => {
    const own = readings.filter((r) => r.format === format && r.seconds > 0);
    return {
      format,
      readings: own.length,
      frames: spread(own.map((r) => r.frameBytes / r.seconds)),
      states: spread(own.map((r) => r.stateBytes / r.seconds)),
      peak: Math.max(0, ...own.map((r) => r.peakFrameBytes)),
      wire: spread(own.map((r) => r.wireBytes / r.seconds)),
    };
  });
}

/** What the measured server reports (soak-room-server.ts). */
export type ServerReading = {
  battles: number;
  ticks: number;
  /** How late each tick ran after it was due, ms. */
  lateness: { median: number; p99: number; max: number };
  /** Ticks that ran when the next one was already due (50 ms late or more). */
  late: number;
  cpuMs: number;
  wallMs: number;
  loopDelayMaxMs: number;
  maxRssMb: number;
};

/** The tick lateness of a battle's frames, from the battle's opening. */
export class Lateness {
  private readonly values: number[] = [];
  private lateTicks = 0;

  /** The k-th tick (from 1) ran `ms` after the battle opened. */
  tick(k: number, ms: number, tickMs: number): void {
    const late = ms - k * tickMs;
    this.values.push(late);
    if (late >= tickMs) this.lateTicks++;
  }

  reading(): Pick<ServerReading, "ticks" | "lateness" | "late"> {
    const sorted = [...this.values].sort((a, b) => a - b);
    const at = (share: number) =>
      sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ??
      0;
    return {
      ticks: sorted.length,
      lateness: { median: at(0.5), p99: at(0.99), max: sorted.at(-1) ?? 0 },
      late: this.lateTicks,
    };
  }
}

export type SessionCheck = { battles: number; mismatches: number[] };

/** Replays every battle of a downloaded session against its final hash. */
export function checkSession(session: RoomSessionFile): SessionCheck {
  return {
    battles: session.battles.length,
    mismatches: session.battles
      .filter((b) => battleHash(replayLog(b.log)) !== b.log.finalHash)
      .map((b) => b.n),
  };
}

/** The RTT summaries of every player in every battle (D26), whole ms. */
export type RttReading = {
  /** Player-battles with a summary. */
  readings: number;
  medians: Spread;
  p95s: Spread;
};

export function rttReading(sessions: readonly RoomSessionFile[]): RttReading {
  const rtts = sessions.flatMap((s) => s.battles.flatMap((b) => b.summary.rtt));
  return {
    readings: rtts.length,
    medians: spread(rtts.map((r) => r.medianMs)),
    p95s: spread(rtts.map((r) => r.p95Ms)),
  };
}

/** What --open checks besides the battles (P's O4). */
export type OpenReading = {
  /** The visitors' reach and the join limit, through the clients' address. */
  checks: { name: string; ok: boolean; detail: string }[];
  /** Seconds from the room's return after a result to its next battle. */
  gaps: number[];
  /** Humans seated in each battle the room drew, and its arena. */
  drawn: { n: number; arena: string; seated: number }[];
};

export type SoakRoomResult = {
  id: string;
  options: SoakRoomOptions;
  minutes: number;
  server: ServerReading;
  readings: readonly SocketBattle[];
  battles: {
    room: number;
    n: number;
    format: string;
    seconds: number;
    winner: number | null;
  }[];
  sessions: SessionCheck[];
  /** The database file and its WAL at the end, MB. */
  dbMb: number;
  /** Sockets by the extensions they agreed on ("" for none; D38, D6a). */
  extensions: Record<string, number>;
  /** The server's RTT of the sessions' players (P's D6a). */
  rtt: RttReading;
  /** The open room's checks and own starts (--open), else null. */
  open: OpenReading | null;
  /** Sockets the server dropped, rejects by reason and client errors. */
  drops: number;
  rejects: Record<string, number>;
  errors: string[];
};

/**
 * What must hold for the run to count: every battle played and replayed, no
 * socket dropped, no tick later than the next. The bandwidth is a reading
 * against the budget, told apart.
 */
export function verdicts(result: SoakRoomResult) {
  const { options } = result;
  const expected = options.rooms * options.battles;
  const five = bandwidth(result.readings).find((b) => b.format === FIVE.label);
  return {
    played: result.battles.length === expected && result.errors.length === 0,
    replayed:
      result.sessions.length === options.rooms &&
      result.sessions.every(
        (s) => s.battles === options.battles && s.mismatches.length === 0,
      ),
    connected: result.drops === 0,
    onTime: result.server.late === 0,
    bandwidth: five === undefined ? null : five.wire.max <= FRAME_BUDGET,
    open: result.open === null ? null : result.open.checks.every((c) => c.ok),
  };
}

export function passed(result: SoakRoomResult): boolean {
  const v = verdicts(result);
  return v.played && v.replayed && v.connected && v.onTime && v.open !== false;
}

export function report(result: SoakRoomResult): string {
  const { options, server } = result;
  const v = verdicts(result);
  const ok = (good: boolean) => (good ? "OK" : "FAILED");
  const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)}`;
  const cpuShare = (100 * server.cpuMs) / server.wallMs;
  const seconds = result.battles.reduce((a, b) => a + b.seconds, 0);
  const sockets = Object.values(result.extensions).reduce((a, b) => a + b, 0);
  const extensions = Object.entries(result.extensions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ext, n]) => `${ext === "" ? "none" : `\`${ext}\``} on ${n}`)
    .join(", ");
  const { rtt } = result;
  const rejects = Object.entries(result.rejects)
    .map(([reason, n]) => `${reason} ${n}`)
    .join(", ");
  return [
    `# Room soak ${result.id}`,
    "",
    `- **Result:** ${ok(passed(result))}` +
      (v.bandwidth === false
        ? "; bandwidth OVER the 16 KB/s budget (spec section 7)"
        : v.bandwidth === true
          ? "; bandwidth within budget"
          : "; no 5x5 measured"),
    `- ${options.rooms} rooms at once, ${PLAYERS} players and ${SPECTATORS} ` +
      `spectators each (WebSocket), ${options.battles} battles per room, ` +
      `input seed ${options.seed}; ${result.minutes.toFixed(1)} min real`,
    `- **Clients' address:** ${clientBase(options).http}` +
      (options.via === undefined
        ? " (the local server)"
        : ` (the server on localhost:${options.port})`),
    `- Battles: ${result.battles.length} played (${ok(v.played)}), ` +
      `${seconds.toFixed(0)} battle-seconds; draws ` +
      `${result.battles.filter((b) => b.winner === null).length}`,
    `- Sessions downloaded and replayed (${ok(v.replayed)}): ` +
      result.sessions
        .map((s) =>
          s.mismatches.length === 0
            ? `${s.battles} battles, every hash the same`
            : `DIFFERENT hash in ${s.mismatches.join(", ")}`,
        )
        .join("; "),
    `- Sockets dropped: ${result.drops} (${ok(v.connected)}); inputs ` +
      `refused: ${rejects === "" ? "none" : rejects}`,
    `- **Late ticks: ${server.late} of ${server.ticks}** (${ok(v.onTime)}; ` +
      `late: run when the next tick was already due). Lateness: median ` +
      `${server.lateness.median.toFixed(1)} ms, p99 ` +
      `${server.lateness.p99.toFixed(1)} ms, max ` +
      `${server.lateness.max.toFixed(1)} ms; event loop delay max ` +
      `${server.loopDelayMaxMs.toFixed(0)} ms`,
    `- **Server CPU:** ${(server.cpuMs / 1000).toFixed(1)} s over ` +
      `${(server.wallMs / 1000).toFixed(0)} s: ${cpuShare.toFixed(1)}% of one ` +
      `core, ${(cpuShare / options.rooms).toFixed(1)}% per room`,
    `- Server memory max ${server.maxRssMb.toFixed(0)} MB; database ` +
      `${result.dbMb.toFixed(1)} MB at the end`,
    "",
    `- **Extensions negotiated:** ${extensions === "" ? "no socket" : extensions} ` +
      `(of ${sockets} sockets)`,
    `- **RTT** (the server's pings to every player of the room, ` +
      `spectators included; ${rtt.readings} player-battles): median ` +
      `of the battles' medians ${rtt.medians.median} ms (worst ` +
      `${rtt.medians.max}); p95 median ${rtt.p95s.median} ms, worst ` +
      `${rtt.p95s.max} ms`,
    "",
    "## Bytes per socket per second, during battles (KB)",
    "",
    "One reading per socket per battle, from the battle's opening to its " +
      "result. The wire columns are everything the socket read, compressed " +
      "when the socket agreed to it, and framed (frames, roomState, pings, " +
      "acks), before TLS on wss: the budgeted ones. The " +
      "others are the messages' JSON before compression; roomState goes out " +
      "on every change, the RTTs included.",
    "",
    "| Format | Readings | Wire mean | Wire worst | Frames JSON median | Frames mean | Frames worst | Frames, peak second | roomState mean | roomState worst |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...bandwidth(result.readings).map(
      (b) =>
        `| ${b.format} | ${b.readings} | ${kb(b.wire.mean)} | ` +
        `${kb(b.wire.max)} | ${kb(b.frames.median)} | ` +
        `${kb(b.frames.mean)} | ${kb(b.frames.max)} | ${kb(b.peak)} | ` +
        `${kb(b.states.mean)} | ${kb(b.states.max)} |`,
    ),
    "",
    ...(result.open === null ? [] : openReport(result.open)),
    ...(result.errors.length > 0
      ? ["## Errors", "", ...result.errors.map((e) => `- ${e}`), ""]
      : []),
  ].join("\n");
}

function openReport(open: OpenReading): string[] {
  const gaps = spread(open.gaps);
  return [
    "## The open room (--open)",
    "",
    `The room started every battle by itself (the soak sent no start): ` +
      `from its return after a result to the next battle median ` +
      `${gaps.median.toFixed(1)} s, worst ${gaps.max.toFixed(1)} s.`,
    "",
    "| Check | Result |",
    "| --- | --- |",
    ...open.checks.map(
      (c) =>
        `| ${c.name} | ${c.ok ? "OK" : "FAILED"}${c.detail === "" ? "" : ` (${c.detail})`} |`,
    ),
    "",
    "| Battle | Arena drawn | Humans seated |",
    "| --- | --- | --- |",
    ...open.drawn.map((d) => `| ${d.n} | ${d.arena} | ${d.seated} |`),
    "",
  ];
}

export function battlesCsv(result: SoakRoomResult): string {
  return [
    "room,battle,format,socket,seconds,frames,frameBytes,stateBytes,peakFrameBytes,wireBytes",
    ...result.readings.map((r) =>
      [
        r.room,
        r.battle,
        r.format,
        r.socket,
        r.seconds.toFixed(2),
        r.frames,
        r.frameBytes,
        r.stateBytes,
        r.peakFrameBytes,
        r.wireBytes,
      ].join(","),
    ),
    "",
  ].join("\n");
}
