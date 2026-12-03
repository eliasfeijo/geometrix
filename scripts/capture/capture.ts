#!/usr/bin/env node
// npm run capture: screenshots of the real game and the battle lab, for the
// docs (docs/OVERVIEW.md). It builds the client, starts a private server on
// its own port with a throwaway database, creates two bot-vs-bot worlds with a
// human guest on Blue, and a combat room with three guests, and drives the
// pages in a headless Chromium (Playwright). Everything lands in runs/capture-<id>/ (ignored by git): pick
// the frames worth keeping and copy them to docs/img/ by hand.
//
// The worlds run in real time, so two runs never give the same pictures.
// Development only.

import { mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium, type Browser, type Page } from "playwright";
import {
  buildClient,
  ROOT,
  runId,
  Server,
  sleep,
  waitUntil,
  type World,
} from "./shared.ts";

const USAGE = `usage: npm run capture -- [options]

  --port <n>      the private server's port (default 8097)
  --seed <n>      the worlds' seed (default 7)
  --only <a,b>    only these scenes (default: all). Scenes: ${"\n                  "}lobby, world-start, inspector, battle, lab, room, room-battle,${"\n                  "}world-late, replay
  --no-build      serve the client build already in apps/client/dist
  --width <n>     viewport width (default 1440)
  --height <n>    viewport height (default 900)
`;

const SCENES = [
  "lobby",
  "world-start",
  "inspector",
  "battle",
  "lab",
  "room",
  "room-battle",
  "world-late",
  "replay",
] as const;
type Scene = (typeof SCENES)[number];

/** The fast world (×2000) reaches its third day in about 110 real seconds. */
const FAST_MULTIPLIER = 2000;
/** The slow world (×600) gives battles that open while the page watches. */
const SLOW_MULTIPLIER = 600;

type Options = {
  port: number;
  seed: number;
  scenes: Set<Scene>;
  build: boolean;
  width: number;
  height: number;
};

function parseOptions(args: string[]): Options {
  const { values } = parseArgs({
    args,
    options: {
      port: { type: "string" },
      seed: { type: "string" },
      only: { type: "string" },
      "no-build": { type: "boolean" },
      width: { type: "string" },
      height: { type: "string" },
      help: { type: "boolean" },
    },
    strict: true,
  });
  if (values.help === true) {
    console.log(USAGE);
    process.exit(0);
  }
  const int = (name: string, raw: string | undefined, fallback: number) => {
    if (raw === undefined) return fallback;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`--${name} must be a non-negative integer`);
    }
    return value;
  };
  const scenes = new Set<Scene>();
  for (const name of values.only?.split(",") ?? SCENES) {
    const scene = SCENES.find((s) => s === name.trim());
    if (scene === undefined) throw new Error(`unknown scene: ${name}`);
    scenes.add(scene);
  }
  return {
    port: int("port", values.port, 8097),
    seed: int("seed", values.seed, 7),
    scenes,
    build: values["no-build"] !== true,
    width: int("width", values.width, 1440),
    height: int("height", values.height, 900),
  };
}

/** Clicks the middle of an SVG element (the map picks cells by position). */
async function clickCenter(page: Page, selector: string): Promise<boolean> {
  const box = await page.locator(selector).first().boundingBox();
  if (box === null) return false;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  return true;
}

/**
 * With several actors under the click, the map lists them (R spec D23):
 * picks the first line that matches.
 */
async function choose(page: Page, line: RegExp): Promise<void> {
  const row = page.locator(".stack-row").filter({ hasText: line });
  if ((await row.count()) > 0) await row.first().click();
}

class Capture {
  readonly shots: string[] = [];
  private readonly outDir: string;

  constructor(outDir: string) {
    this.outDir = outDir;
  }

  async shot(page: Page, name: string): Promise<void> {
    const path = `${this.outDir}/${name}.png`;
    await page.screenshot({ path });
    this.shots.push(path);
    console.log(`  ${name}.png`);
  }
}

async function lobby(page: Page, server: Server, capture: Capture) {
  await page.goto(server.base);
  await page
    .getByText(/Mundo #/)
    .first()
    .waitFor();
  await sleep(500);
  await capture.shot(page, "lobby");
}

/** The slow world's tab: the start under the fog and a creep's rules. */
async function worldStart(
  page: Page,
  scenes: Set<Scene>,
  capture: Capture,
): Promise<void> {
  await page.locator("g.creep").first().waitFor();
  // About one world hour at ×600: the first road and deliveries show.
  await sleep(6000);
  if (scenes.has("world-start")) await capture.shot(page, "world-start");
  if (scenes.has("inspector") && (await clickCenter(page, "g.creep"))) {
    await choose(page, /carga/);
    await page.getByText("Piloto automático").first().waitFor();
    await sleep(500);
    await capture.shot(page, "inspector");
    await page.keyboard.press("Escape");
  }
}

/**
 * A battle on the slow world: with a human connected, a new battle holds for
 * a few real seconds (R F5), long enough to click its sign on the map, watch
 * it, and dominate the Blue participant, which plays the battle in real time.
 */
async function battle(page: Page, capture: Capture): Promise<void> {
  const found = await waitUntil(async () => {
    if ((await page.locator("g.battle-signs > *").count()) === 0) return false;
    if (!(await clickCenter(page, "g.battle-signs > *"))) return false;
    await choose(page, /^Batalha/);
    const watch = page.getByRole("button", { name: /Assistir|Voltar à/ });
    if ((await watch.count()) === 0) return false;
    await watch.first().click();
    return true;
  }, 240_000);
  if (!found) {
    console.log("  (no battle opened in time: skipped)");
    return;
  }
  await sleep(400);
  await capture.shot(page, "battle-hold");
  const dominate = page.getByRole("button", { name: "Dominar" });
  if ((await dominate.count()) > 0) await dominate.first().click();
  // The hold and the starting countdown come first: tap Space (the basic
  // attack) until a few hits show in the events list, then shoot the fight.
  const fighting = await waitUntil(async () => {
    await page.keyboard.press("Space");
    return (await page.getByText(/ acerta /).count()) >= 3;
  }, 30_000);
  if (fighting) {
    await sleep(300);
    await capture.shot(page, "battle-live");
  }
  const ended = await waitUntil(
    async () => (await page.getByText("A batalha acabou").count()) > 0,
    90_000,
  );
  if (ended) {
    await sleep(500);
    await capture.shot(page, "battle-result");
  }
}

/** The lab: three sides, five creeps, every one played by the gambits AI. */
async function lab(page: Page, server: Server, capture: Capture) {
  await page.goto(`${server.base}/lab.html`);
  const form = page.locator("form").first();
  await form.waitFor();
  await form.locator("select").first().selectOption("pedras");
  const add = form.getByRole("button", { name: "+ participante" });
  await add.nth(0).click();
  await add.nth(1).click();
  await form.getByRole("button", { name: "+ lado" }).click();
  // Selects per participant: DNA, HP, gambits, AI; the last one is "you play".
  const selects = form.locator("select");
  await selects.nth(5).selectOption({ label: "▲ triângulo" });
  await selects.nth(13).selectOption({ label: "■ quadrado" });
  await selects.last().selectOption("");
  await form.getByRole("button", { name: "Começar" }).click();
  await waitUntil(
    async () => (await page.getByText(/acerta/).count()) >= 3,
    60_000,
  );
  await sleep(600);
  await capture.shot(page, "lab");
}

/** A room player's tab, as npm run dev:combat hands it over. */
async function roomTab(
  newPage: () => Promise<Page>,
  server: Server,
  code: string,
  slot: number,
  token: string,
): Promise<Page> {
  const page = await newPage();
  // The controls card of a first visit would cover the room (card-seen.ts).
  await page.addInitScript(() =>
    window.localStorage.setItem("geometrix:controls-seen", "1"),
  );
  await page.goto(`${server.base}/?room=${code}&slot=${slot}#token=${token}`);
  await page.getByText("Na sala").first().waitFor();
  return page;
}

/**
 * The combat mode: a room of three tabs (the admin, a player and a
 * spectator) setting up a 3 x 3 of two humans and four bots; with
 * "room-battle", the battle itself, as played and as watched, its result, and
 * the spectator's training.
 */
async function combatRoom(
  newPage: () => Promise<Page>,
  server: Server,
  scenes: Set<Scene>,
  capture: Capture,
): Promise<void> {
  const { code, token } = await server.post<{ code: string; token: string }>(
    "/api/rooms",
    { name: "Ana" },
  );
  const join = async (name: string) =>
    (
      await server.post<{ token: string }>(`/api/rooms/${code}/players`, {
        name,
      })
    ).token;
  const bia = await join("Bia");
  const caio = await join("Caio");
  const admin = await roomTab(newPage, server, code, 1, token);
  const player = await roomTab(newPage, server, code, 2, bia);
  const watcher = await roomTab(newPage, server, code, 3, caio);
  await admin.getByRole("button", { name: "3×3", exact: true }).click();
  await admin.getByLabel("Tipo, lado B, lugar 3").waitFor();
  for (const page of [admin, player]) {
    await page.getByRole("button", { name: "Jogar", exact: true }).click();
    await sleep(300);
  }
  const bots = ["A, lugar 3", "B, lugar 1", "B, lugar 2", "B, lugar 3"];
  for (const place of bots) {
    await admin.getByLabel(`Tipo, lado ${place}`).selectOption("bot");
    await admin.getByLabel(`Dificuldade, lado ${place}`).waitFor();
  }
  // A round of pings, so the latencies show.
  await sleep(2500);
  if (scenes.has("room")) {
    await capture.shot(admin, "room-admin");
    await capture.shot(player, "room-player");
    // A first visit: the large controls card over the room.
    const dani = await join("Dani");
    const first = await newPage();
    await first.goto(`${server.base}/?room=${code}&slot=4#token=${dani}`);
    await first.getByRole("dialog", { name: "Como jogar" }).waitFor();
    await capture.shot(first, "room-card");
    await first.close();
  }
  if (!scenes.has("room-battle")) return;
  await admin.getByRole("button", { name: "Iniciar batalha" }).click();
  await sleep(1200);
  await capture.shot(admin, "room-countdown");
  // Tap Space until a few hits show, then shoot the fight on both screens.
  const fighting = await waitUntil(async () => {
    await admin.keyboard.press("Space");
    return (await admin.getByText(/ acerta /).count()) >= 3;
  }, 60_000);
  if (fighting) {
    await capture.shot(admin, "room-battle");
    await capture.shot(watcher, "room-battle-watch");
  }
  const over = await waitUntil(
    async () => (await admin.locator(".room-verdict").count()) > 0,
    180_000,
  );
  if (over) {
    await sleep(600);
    await capture.shot(admin, "room-verdict");
    await admin.getByText(/De volta à sala/).waitFor();
    await sleep(600);
    await capture.shot(admin, "room-result");
  }
  await watcher.getByRole("button", { name: "Treinar" }).click({
    timeout: 30_000,
  });
  await watcher.getByRole("button", { name: "Começar" }).click();
  // It starts paused with the card; H resumes after the countdown.
  await watcher.getByRole("dialog", { name: "Como jogar" }).waitFor();
  await capture.shot(watcher, "room-training-card");
  await watcher.keyboard.press("h");
  await sleep(4500);
  await capture.shot(watcher, "room-training");
  for (const page of [admin, player, watcher]) await page.close();
}

/** The replay of the fast world, once it ended, halfway through. */
async function replay(
  page: Page,
  server: Server,
  world: World,
  capture: Capture,
) {
  const ended = await waitUntil(
    async () => (await server.status(world.id)) === "ended",
    240_000,
    1000,
  );
  if (!ended) {
    console.log("  (the fast world did not end in time: skipped)");
    return;
  }
  await page.goto(`${server.base}/?replay=${world.id}`);
  const range = page.locator("input.timeline");
  await range.waitFor();
  const max = Number(await range.getAttribute("max"));
  await range.evaluate(
    (element, value) => {
      const input = element as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(input, String(value));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    Math.floor(max * 0.55),
  );
  await page.waitForFunction(
    () => !document.body.innerText.includes("re-simulando"),
    null,
    { timeout: 120_000 },
  );
  await sleep(1500);
  await capture.shot(page, "replay");
}

async function main(): Promise<void> {
  let options: Options;
  try {
    options = parseOptions(process.argv.slice(2));
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${USAGE}`);
    process.exit(2);
  }
  const { scenes } = options;
  const outDir = new URL(`runs/capture-${runId()}`, ROOT).pathname;
  mkdirSync(outDir, { recursive: true });

  if (options.build) buildClient();

  const server = new Server(options.port, outDir);
  let browser: Browser | null = null;
  try {
    await server.ready();
    const capture = new Capture(outDir);
    browser = await chromium.launch();
    const viewport = { width: options.width, height: options.height };
    const newPage = () => browser!.newPage({ viewport });

    const needFast = scenes.has("world-late") || scenes.has("replay");
    const needSlow = ["world-start", "inspector", "battle"].some((s) =>
      scenes.has(s as Scene),
    );
    // The fast world starts first: it takes the longest to get anywhere.
    const fast = needFast
      ? await server.world(options.seed, FAST_MULTIPLIER, "Ana")
      : null;
    const fastStart = Date.now();
    const fastPage = fast !== null ? await newPage() : null;
    if (fast !== null) await fastPage?.goto(server.tab(fast));
    const slow = needSlow
      ? await server.world(options.seed, SLOW_MULTIPLIER, "Bia")
      : null;

    console.log(`capturing into ${outDir}`);
    if (scenes.has("lobby")) await lobby(await newPage(), server, capture);
    if (slow !== null) {
      const page = await newPage();
      await page.goto(server.tab(slow));
      await worldStart(page, scenes, capture);
      if (scenes.has("battle")) await battle(page, capture);
      await page.close();
    }
    if (scenes.has("lab")) await lab(await newPage(), server, capture);
    if (scenes.has("room") || scenes.has("room-battle")) {
      await combatRoom(newPage, server, scenes, capture);
    }
    if (fast !== null && fastPage !== null && scenes.has("world-late")) {
      // Day 3 of 3: about 0.85 of the world at ×2000.
      await sleep(Math.max(0, 110_000 - (Date.now() - fastStart)));
      await capture.shot(fastPage, "world-late");
    }
    if (fast !== null && scenes.has("replay")) {
      await replay(await newPage(), server, fast, capture);
    }
    console.log(`${capture.shots.length} screenshots in ${outDir}`);
  } finally {
    await browser?.close();
    server.stop();
  }
}

await main();
