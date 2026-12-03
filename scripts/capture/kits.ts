#!/usr/bin/env node
// npm run capture:kits: one animated GIF per DNA kit move (the square's
// straight charge, the triangle's parry, riposte, shadow step and guard, the
// circle's fan, everyone's dodge), recorded from the battle lab, for the docs
// (docs/OVERVIEW.md).
//
// Every clip is an AI-only battle, which the lab plays deterministically: a
// first pass at the lab's "instant" speed tries seeds until the events list
// shows the move (each clip's `find`), and a second pass replays that seed at
// ×1 and records the moment with Chromium's screencast. The frames are
// cropped around the fighters and turned into a GIF by ffmpeg (on the PATH).
// The kits and wind-ups are the world's (params/battle.json). Only what the
// battle AI does can be shown: it never breaks a guard nor reflects a shot
// (its parry catches the shot first).
//
// Everything lands in runs/capture-kits-<id>/ (ignored by git): each clip's
// GIF and, in <clip>.txt, its seed and the events it shows (for its caption).
// Copy the keepers to docs/img/overview/kit-<clip>.gif by hand. Development
// only.

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium, type CDPSession, type Page } from "playwright";
import {
  buildClient,
  ROOT,
  runId,
  Server,
  sleep,
  waitUntil,
} from "./shared.ts";

type Dna = "square" | "triangle" | "circle";
type Reaction = "slow" | "normal" | "hard";
type Member = { dna: Dna; reaction?: Reaction };

/** An events-list line: its battle time in seconds and its text. */
type Line = { s: number; text: string };
/** The battle seconds a clip shows. */
type Span = { from: number; to: number };

type Clip = {
  name: string;
  /** What it shows, for the log. */
  what: string;
  arena: "aberta" | "pedras" | "corredor";
  sides: Member[][];
  /** The moment to show in a battle's events, or null if it is not there. */
  find(lines: Line[]): Span | null;
  /** Playback speed in ‰ of real time (default 1000). */
  speedPermille?: number;
};

/**
 * The first line matching `first` followed, within `withinS` seconds, by one
 * matching each of `then` in order: the span from the first to the last,
 * when `ok` accepts it.
 */
function sequence(
  lines: Line[],
  first: RegExp,
  then: RegExp[],
  withinS: number,
  ok: (span: Span) => boolean = () => true,
): Span | null {
  for (let i = 0; i < lines.length; i++) {
    if (!first.test(lines[i]!.text)) continue;
    const start = lines[i]!.s;
    let at = i;
    let found = true;
    for (const next of then) {
      const j = lines.findIndex(
        (l, k) => k > at && l.s - start <= withinS && next.test(l.text),
      );
      if (j < 0) {
        found = false;
        break;
      }
      at = j;
    }
    const span = { from: start, to: lines[at]!.s };
    if (found && ok(span)) return span;
  }
  return null;
}

const pad = (span: Span | null, before: number, after: number) =>
  span === null ? null : { from: span.from - before, to: span.to + after };

const CLIPS: Clip[] = [
  {
    name: "square-charge",
    what: "■ the straight charge: a run that speeds up and strikes on impact",
    arena: "aberta",
    sides: [[{ dna: "square", reaction: "hard" }], [{ dna: "circle" }]],
    // A run long enough to see it speed up, early: both still healthy.
    find: (lines) =>
      pad(
        sequence(
          lines,
          /■\) investe$/,
          [/■\) investe em /],
          3,
          (run) => run.to - run.from >= 0.8 && run.from <= 10,
        ),
        0.6,
        0.9,
      ),
  },
  {
    name: "triangle-combo",
    what: "▲ the whole combo: parry, riposte, shadow step, backstab",
    arena: "aberta",
    sides: [[{ dna: "square" }], [{ dna: "triangle", reaction: "hard" }]],
    find: (lines) =>
      pad(
        sequence(
          lines,
          /▲\) apara /,
          [
            /▲\) contra-ataca/,
            /▲\) passa às costas/,
            /▲\) acerta .* pelas costas/,
          ],
          3.5,
        ),
        1,
        0.9,
      ),
    speedPermille: 500,
  },
  {
    name: "triangle-return",
    what: "▲ the parry against a shot: caught and sent back",
    arena: "aberta",
    sides: [
      [{ dna: "circle", reaction: "hard" }],
      [{ dna: "triangle", reaction: "hard" }],
    ],
    find: (lines) =>
      pad(
        sequence(lines, /▲\) segura o tiro/, [/▲\) devolve o tiro/], 1),
        1.2,
        1,
      ),
    speedPermille: 500,
  },
  {
    name: "triangle-guard",
    what: "▲ the guard: a raised shield that blocks what comes at its face",
    arena: "aberta",
    sides: [
      [{ dna: "circle", reaction: "hard" }],
      [{ dna: "triangle", reaction: "hard" }],
    ],
    find: (lines) =>
      pad(
        sequence(lines, /▲\) levanta a guarda/, [/▲\) bloqueia /], 2),
        0.6,
        0.9,
      ),
  },
  {
    name: "circle-fan",
    what: "● the fan: three shots whose reach grows with the bar",
    arena: "aberta",
    sides: [[{ dna: "circle", reaction: "hard" }], [{ dna: "square" }]],
    find: (lines) => pad(sequence(lines, /●\) dispara o leque/, [], 0), 1.3, 1),
  },
  {
    name: "dodge",
    what: "the dodge: a two-cell dash, untouchable, here out of reach",
    arena: "aberta",
    sides: [[{ dna: "square" }], [{ dna: "triangle", reaction: "hard" }]],
    find: (lines) => pad(sequence(lines, /▲\) esquiva/, [], 0), 1, 1),
    speedPermille: 500,
  },
];

type Options = {
  port: number;
  clips: Clip[];
  seeds: number;
  width: number;
  fps: number;
  build: boolean;
};

function parseOptions(args: string[]): Options {
  const { values } = parseArgs({
    args,
    options: {
      port: { type: "string" },
      only: { type: "string" },
      seeds: { type: "string" },
      width: { type: "string" },
      fps: { type: "string" },
      "no-build": { type: "boolean" },
      help: { type: "boolean" },
    },
    strict: true,
  });
  if (values.help === true) {
    console.log(usage());
    process.exit(0);
  }
  const int = (name: string, raw: string | undefined, fallback: number) => {
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new Error(`--${name} must be a positive integer`);
    }
    return value;
  };
  const names = values.only?.split(",").map((n) => n.trim());
  const clips =
    names === undefined
      ? CLIPS
      : names.map((name) => {
          const clip = CLIPS.find((c) => c.name === name);
          if (clip === undefined) throw new Error(`unknown clip: ${name}`);
          return clip;
        });
  return {
    port: int("port", values.port, 8096),
    clips,
    seeds: int("seeds", values.seeds, 300),
    width: int("width", values.width, 560),
    fps: int("fps", values.fps, 20),
    build: values["no-build"] !== true,
  };
}

const usage = () => `usage: npm run capture:kits -- [options]

  --port <n>      the private server's port (default 8096)
  --only <a,b>    only these clips (default: all). Clips:
                  ${CLIPS.map((c) => c.name).join(", ")}
  --seeds <n>     the seeds each clip tries, from 1 (default 300)
  --width <n>     the GIFs' width in pixels (default 560)
  --fps <n>       the GIFs' frame rate (default 20)
  --no-build      serve the client build already in apps/client/dist
`;

/** The world's wind-ups, which the lab does not start from. */
function worldWindups(): Record<"square" | "triangle", number> {
  const battle = JSON.parse(
    readFileSync(new URL("params/battle.json", ROOT), "utf8"),
  ) as { dna: Record<Dna, { windupMs: number }> };
  return {
    square: battle.dna.square.windupMs,
    triangle: battle.dna.triangle.windupMs,
  };
}

/** Fills the lab's form with a clip's battle (every kit is on by default). */
async function setUp(page: Page, clip: Clip): Promise<void> {
  await page.goto(page.url());
  const form = page.locator("form.lab-setup");
  await form.waitFor();
  await form.locator("#setup-arena").selectOption(clip.arena);
  for (let side = 0; side < clip.sides.length; side++) {
    if (side >= 2) await form.getByRole("button", { name: "+ lado" }).click();
    const members = clip.sides[side]!;
    for (let i = 0; i < members.length; i++) {
      if (i > 0) {
        await form
          .locator("fieldset.lab-side")
          .nth(side)
          .getByRole("button", { name: "+ participante" })
          .click();
      }
      const m = members[i]!;
      await form.locator(`#setup-${side}-${i}-dna`).selectOption(m.dna);
      await form
        .locator(`#setup-${side}-${i}-reaction`)
        .selectOption(m.reaction ?? "normal");
    }
  }
  const windups = worldWindups();
  for (const dna of ["square", "triangle"] as const) {
    await form
      .locator(`#setup-windup-${dna}`)
      .selectOption(String(windups[dna]));
  }
  await form.locator("#setup-you").selectOption("");
}

async function speed(page: Page, name: string): Promise<void> {
  await page
    .getByRole("group", { name: "Velocidade" })
    .getByRole("button", { name })
    .click();
}

/** The events list, oldest first. */
async function lines(page: Page): Promise<Line[]> {
  const rows = await page.locator("ol.battle-events li").evaluateAll((items) =>
    items.map((li) => {
      const time = li.querySelector(".battle-time")?.textContent ?? "";
      return {
        s: Number.parseFloat(time),
        text: (li.textContent ?? "").slice(time.length),
      };
    }),
  );
  return rows.reverse();
}

/** Plays `seed` at the lab's instant speed; its events, oldest first. */
async function playInstant(page: Page, seed: number): Promise<Line[]> {
  await page.locator("#setup-seed").fill(String(seed));
  await page.getByRole("button", { name: "Começar", exact: true }).click();
  await waitUntil(
    async () => (await page.getByText(/^fim:/).count()) > 0,
    30_000,
    50,
  );
  return lines(page);
}

/** The lab's clock, in battle seconds. */
async function clock(page: Page): Promise<number> {
  const text = (await page.locator(".lab-clock").textContent()) ?? "";
  const s = Number.parseFloat(text);
  return Number.isNaN(s) ? -1 : s;
}

async function waitClock(page: Page, s: number): Promise<void> {
  await page.waitForFunction(
    (target) => {
      const text = document.querySelector(".lab-clock")?.textContent ?? "";
      const now = Number.parseFloat(text);
      return !Number.isNaN(now) && now >= target;
    },
    s,
    { polling: "raf", timeout: 120_000 },
  );
}

/** The arena in the page: its box in CSS pixels and its size in cells. */
type ArenaBox = { x: number; y: number; scale: number; w: number; h: number };

async function arenaBox(page: Page): Promise<ArenaBox> {
  return page.locator("svg.battle-arena").evaluate((svg) => {
    const rect = svg.getBoundingClientRect();
    const box = (svg as SVGSVGElement).viewBox.baseVal;
    const scale = Math.min(rect.width / box.width, rect.height / box.height);
    return {
      x: rect.x + (rect.width - box.width * scale) / 2,
      y: rect.y + (rect.height - box.height * scale) / 2,
      scale,
      w: box.width,
      h: box.height,
    };
  });
}

/**
 * The creeps' centers in cells, from their name labels (drawn at the
 * center's x, 1.2 cells below it).
 */
async function creepCells(page: Page): Promise<{ x: number; y: number }[]> {
  return page.locator("g.battle-creep text.battle-name").evaluateAll((labels) =>
    labels.map((label) => ({
      x: Number(label.getAttribute("x")),
      y: Number(label.getAttribute("y")) - 1.2,
    })),
  );
}

type Frame = { file: string; at: number };

/**
 * A large page: the arena fills it, so the small part a GIF crops still has
 * about 35 pixels per cell. Larger pages drop the headless screencast below
 * 25 frames per second.
 */
const VIEWPORT = { width: 1920, height: 1200 };

/** An image's width in pixels, by ffprobe. */
function imageWidth(file: string): number {
  const probe = spawnSync(
    "ffprobe",
    [
      ...["-v", "error", "-select_streams", "v:0"],
      ...["-show_entries", "stream=width", "-of", "csv=p=0", file],
    ],
    { encoding: "utf8" },
  );
  const width = Number.parseInt(probe.stdout, 10);
  if (!(width > 0)) throw new Error(`ffprobe could not read ${file}`);
  return width;
}

/**
 * Records the page's frames from now until `stop` resolves, as PNG: JPEG's
 * noise changes every frame and doubles the GIF.
 */
async function record(
  cdp: CDPSession,
  dir: string,
  stop: Promise<void>,
): Promise<Frame[]> {
  const frames: Frame[] = [];
  const onFrame = (event: {
    data: string;
    sessionId: number;
    metadata: { timestamp?: number };
  }) => {
    const file = `${dir}/f${String(frames.length).padStart(5, "0")}.png`;
    writeFileSync(file, Buffer.from(event.data, "base64"));
    frames.push({ file, at: event.metadata.timestamp ?? Date.now() / 1000 });
    void cdp
      .send("Page.screencastFrameAck", { sessionId: event.sessionId })
      .catch(() => {});
  };
  cdp.on("Page.screencastFrame", onFrame);
  await cdp.send("Page.startScreencast", {
    format: "png",
    everyNthFrame: 1,
  });
  await stop;
  await cdp.send("Page.stopScreencast");
  cdp.off("Page.screencastFrame", onFrame);
  return frames;
}

/** The GIF's window in cells: the fighters with a margin, 8:5. */
function cropCells(
  points: { x: number; y: number }[],
  arena: ArenaBox,
): { x: number; y: number; w: number; h: number } {
  const ASPECT = 1.6;
  const MARGIN = 2.5;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs) - MARGIN;
  const maxX = Math.max(...xs) + MARGIN;
  const minY = Math.min(...ys) - MARGIN;
  const maxY = Math.max(...ys) + MARGIN;
  let w = Math.max(12, maxX - minX);
  let h = Math.max(12 / ASPECT, maxY - minY);
  if (w / h < ASPECT) w = h * ASPECT;
  else h = w / ASPECT;
  w = Math.min(w, arena.w);
  h = Math.min(h, arena.h);
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(Math.max(v, lo), hi);
  const x = clamp((minX + maxX) / 2 - w / 2, 0, arena.w - w);
  const y = clamp((minY + maxY) / 2 - h / 2, 0, arena.h - h);
  return { x, y, w, h };
}

function encode(
  frames: Frame[],
  dir: string,
  out: string,
  crop: { x: number; y: number; w: number; h: number },
  options: Options,
  speedPermille: number,
): void {
  const list = frames
    .map((f, i) => {
      const next = frames[i + 1]?.at ?? f.at + 0.05;
      return `file '${f.file}'\nduration ${(next - f.at).toFixed(4)}`;
    })
    .join("\n");
  // The concat demuxer takes the last file's duration only when it is listed
  // again.
  writeFileSync(
    `${dir}/frames.txt`,
    `${list}\nfile '${frames.at(-1)!.file}'\n`,
  );
  const even = (n: number) => 2 * Math.round(n / 2);
  const filters = [
    `crop=${even(crop.w)}:${even(crop.h)}:${even(crop.x)}:${even(crop.y)}`,
    `setpts=${(1000 / speedPermille).toFixed(3)}*PTS`,
    `fps=${options.fps}`,
    `scale=${options.width}:-2:flags=lanczos`,
    "split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
  ].join(",");
  const ffmpeg = spawnSync(
    "ffmpeg",
    [
      ...["-y", "-loglevel", "error"],
      ...["-f", "concat", "-safe", "0", "-i", `${dir}/frames.txt`],
      ...["-vf", filters, "-loop", "0", out],
    ],
    { stdio: "inherit" },
  );
  if (ffmpeg.status !== 0) throw new Error(`ffmpeg failed for ${out}`);
}

async function capture(
  page: Page,
  cdp: CDPSession,
  clip: Clip,
  options: Options,
  outDir: string,
): Promise<boolean> {
  console.log(`${clip.name}: ${clip.what}`);
  await setUp(page, clip);
  await speed(page, "instantâneo");
  let found: { seed: number; span: Span; lines: Line[] } | null = null;
  for (let seed = 1; seed <= options.seeds && found === null; seed++) {
    const lines = await playInstant(page, seed);
    const span = clip.find(lines);
    if (span !== null) found = { seed, span, lines };
  }
  if (found === null) {
    console.log(`  not found in seeds 1–${options.seeds}: skipped`);
    return false;
  }
  const { seed, span } = found;
  const from = Math.max(0, span.from);
  console.log(`  seed ${seed}, ${from.toFixed(1)}–${span.to.toFixed(1)} s`);
  // What the clip shows, for its caption: the events of its span.
  const shown = found.lines
    .filter((l) => l.s >= from && l.s <= span.to)
    .map((l) => `${l.s.toFixed(1)} s  ${l.text}`);
  const setup = clip.sides
    .map((members) =>
      members.map((m) => `${m.dna} (${m.reaction ?? "normal"})`).join(", "),
    )
    .join(" × ");
  writeFileSync(
    `${outDir}/${clip.name}.txt`,
    `${clip.what}\n${clip.arena}, ${setup}, seed ${seed}\n\n${shown.join("\n")}\n`,
  );

  // The same battle at ×1: nobody plays it, so it repeats the instant one.
  await speed(page, "×1");
  await page.getByRole("button", { name: "Começar", exact: true }).click();
  await waitClock(page, from);
  const dir = `${outDir}/${clip.name}`;
  mkdirSync(dir, { recursive: true });
  const arena = await arenaBox(page);
  const points: { x: number; y: number }[] = [];
  // Until the span's end, or a little past the battle's when it comes first
  // (the clock stops there), with a deadline in case the page stalls.
  const deadline = Date.now() + (span.to - from) * 1000 + 5000;
  const ended = async () =>
    (await page.getByText(/^fim:/).count()) > 0 || Date.now() > deadline;
  const sampling = (async () => {
    while ((await clock(page)) < span.to) {
      points.push(...(await creepCells(page)));
      if (await ended()) {
        await sleep(700);
        break;
      }
      await sleep(100);
    }
  })();
  const frames = await record(cdp, dir, sampling);
  if (frames.length < 2 || points.length === 0) {
    console.log("  no frames: skipped");
    return false;
  }
  const cells = cropCells(points, arena);
  // The frames' pixels per CSS pixel (the screencast ignores the device
  // scale factor, so the page is laid out large instead).
  const dpr = imageWidth(frames[0]!.file) / VIEWPORT.width;
  const crop = {
    x: (arena.x + cells.x * arena.scale) * dpr,
    y: (arena.y + cells.y * arena.scale) * dpr,
    w: cells.w * arena.scale * dpr,
    h: cells.h * arena.scale * dpr,
  };
  const out = `${outDir}/${clip.name}.gif`;
  encode(frames, dir, out, crop, options, clip.speedPermille ?? 1000);
  const seconds = frames.at(-1)!.at - frames[0]!.at;
  console.log(
    `  ${clip.name}.gif: ${frames.length} frames over ${seconds.toFixed(1)} s`,
  );
  return true;
}

async function main(): Promise<void> {
  let options: Options;
  try {
    options = parseOptions(process.argv.slice(2));
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${usage()}`);
    process.exit(2);
  }
  if (spawnSync("ffmpeg", ["-version"]).status !== 0) {
    console.error("ffmpeg is not on the PATH");
    process.exit(2);
  }
  const outDir = new URL(`runs/capture-kits-${runId()}`, ROOT).pathname;
  mkdirSync(outDir, { recursive: true });
  if (options.build) buildClient();

  const server = new Server(options.port, outDir);
  const browser = await chromium.launch();
  try {
    await server.ready();
    const page = await browser.newPage({ viewport: VIEWPORT });
    await page.goto(`${server.base}/lab.html`);
    const cdp = await page.context().newCDPSession(page);
    console.log(`capturing into ${outDir}`);
    let made = 0;
    for (const clip of options.clips) {
      if (await capture(page, cdp, clip, options, outDir)) made++;
    }
    console.log(`${made} GIFs in ${outDir}`);
  } finally {
    await browser.close();
    server.stop();
  }
}

await main();
