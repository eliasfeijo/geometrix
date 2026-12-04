#!/usr/bin/env node
// npm run smoke:open: the open playtest's room on a real server, as visitors
// see it (M2 friends' playtest spec section 11, task O3). It builds the
// client, starts a private server in open mode (GEO_OPEN_ROOM) on its own
// port with a throwaway database, checks the visitors' reach over HTTP, then
// drives a desktop visitor who first watches a bots' battle the room starts
// by itself (D31, D33) and then plays (the countdown restarting on "Jogar",
// D32), a phone visitor who watches and is expelled, the admin's page, a
// phone that enters during the result, and the session as a phone's feed, in
// a headless Chromium (Playwright).
// Screenshots and a report in runs/smoke-open-<id>/ (ignored by git); exits 1
// on any failed check. Development only.

import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium, devices, type Page } from "playwright";
import { buildClient, ROOT, runId, sleep, waitUntil } from "./shared.ts";

const USAGE = `usage: npm run smoke:open -- [options]

  --port <n>    the private server's port (default 8094)
  --no-build    skip the client build (dist must be fresh)`;

const ROOM = "sala-aberta";
/** A battle with one idle-ish human: the inactivity draw bounds it. */
const BATTLE_TIMEOUT_MS = 240_000;

type Check = { name: string; ok: boolean; detail: string };

async function main(): Promise<void> {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        port: { type: "string", default: "8094" },
        "no-build": { type: "boolean", default: false },
      },
    }));
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${USAGE}`);
    process.exit(2);
  }
  const port = Number(values.port);
  const outDir = new URL(`runs/smoke-open-${runId()}`, ROOT).pathname;
  mkdirSync(outDir, { recursive: true });
  if (!values["no-build"]) buildClient();

  const checks: Check[] = [];
  const check = (name: string, ok: boolean, detail = "") => {
    checks.push({ name, ok, detail });
    console.log(
      `${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`,
    );
  };
  const shot = (page: Page, name: string) =>
    page.screenshot({ path: `${outDir}/${name}.png` });

  // The server in open mode, its admin link from its first lines.
  const log = createWriteStream(`${outDir}/server.log`);
  const child = spawn(process.execPath, ["apps/server/src/main.ts"], {
    cwd: ROOT,
    env: {
      ...process.env,
      GEO_PORT: String(port),
      GEO_DB: `${outDir}/geo.db`,
      GEO_OPEN_ROOM: "Sala Aberta",
      GEO_OPEN_ADMIN: "Admin",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let printed = "";
  child.stdout!.on("data", (d: Buffer) => {
    printed += d.toString();
    log.write(d);
  });
  child.stderr!.pipe(log);
  const base = `http://localhost:${port}`;
  const browser = await chromium.launch();
  try {
    if (!(await waitUntil(async () => /#token=\S+/.test(printed), 20_000))) {
      throw new Error("the server printed no admin link: see server.log");
    }
    const adminLink = /(http:\/\/\S+#token=\S+)/.exec(printed)![1]!;

    // D20 over HTTP.
    const post = async (path: string, body: unknown) => {
      const res = await fetch(base + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return {
        status: res.status,
        body: (await res.json()) as { error?: string },
      };
    };
    const config = (await (await fetch(`${base}/api/config`)).json()) as {
      openRoom: string | null;
    };
    check(
      "the config names the open room",
      config.openRoom === ROOM,
      String(config.openRoom),
    );
    const room = await post("/api/rooms", { name: "x" });
    check(
      "no room created",
      room.status === 403 && room.body.error === "openMode",
      String(room.status),
    );
    const world = await post("/api/worlds", {});
    check("no world created", world.status === 403, String(world.status));
    const rooms = (await (await fetch(`${base}/api/rooms`)).json()) as {
      rooms: { code: string }[];
    };
    check(
      "the list has only the open room",
      rooms.rooms.length === 1 && rooms.rooms[0]!.code === ROOM,
      rooms.rooms.map((r) => r.code).join(","),
    );
    // Node's own WebSocket: the server answers the upgrade with a 403.
    const opened = await new Promise<boolean>((done) => {
      const socket = new WebSocket(`${base.replace("http", "ws")}/ws`);
      socket.onopen = () => {
        socket.close();
        done(true);
      };
      socket.onerror = () => done(false);
    });
    check("the world's socket refused", !opened);
    // D30: the room's link preview.
    const shared = await (await fetch(`${base}/?room=${ROOM}`)).text();
    check(
      "the room's link preview",
      shared.includes('content="Sala Aberta · geometrix"') &&
        shared.includes(`content="${base}/og.png"`),
    );
    const image = await fetch(`${base}/og.png`);
    check(
      "the preview image",
      image.ok && image.headers.get("content-type") === "image/png",
    );

    const desktop = () =>
      browser.newContext({ viewport: { width: 1440, height: 900 } });
    const phone = () => browser.newContext(devices["iPhone 13"]);
    const enter = async (page: Page, name: string) => {
      await page.goto(`${base}/?room=${ROOM}`);
      await page.fill("input", name);
      await page.click("button.primary");
      await page.waitForSelector(".room, .battle-screen", { timeout: 15_000 });
      // The first visit's controls card.
      await page.keyboard.press("Escape");
    };

    // The lobby and the name form (D20, D24).
    const anaContext = await desktop();
    const ana = await anaContext.newPage();
    await ana.goto(base);
    await ana.waitForSelector(".lobby-rooms article");
    const lobbyText = await ana.locator("main").innerText();
    check(
      "the lobby shows the open room alone",
      lobbyText.includes("Sala Aberta") &&
        !lobbyText.includes("Modo combate") &&
        !lobbyText.includes("Mundos"),
    );
    await shot(ana, "lobby");
    await ana.goto(`${base}/?room=${ROOM}`);
    await ana.waitForSelector(".room-recording");
    check(
      "the name form's recording notice",
      (await ana.locator(".room-recording").count()) === 1,
    );
    await shot(ana, "entry");
    await enter(ana, "Ana");

    // D31, D33: a spectator alone, and the room counts down to a bots' battle.
    await ana.waitForSelector(".room-next", { timeout: 10_000 });
    check(
      "the banner, watching alone",
      /^Próxima batalha em \d+ s$/.test(
        await ana.locator(".room-next strong").innerText(),
      ),
    );
    await shot(ana, "banner");
    await ana.waitForSelector(".battle-screen", { timeout: 30_000 });
    const who = await ana.locator(".battle-who").innerText();
    check(
      "a bots' battle with only a spectator, and its line",
      who.includes("Batalha de bots") && who.includes("aperte Jogar"),
      who,
    );
    await shot(ana, "bots-battle");

    // The admin's page, by the printed link: it stops the bots' battle.
    const adminContext = await desktop();
    const admin = await adminContext.newPage();
    admin.on("dialog", (dialog) => void dialog.accept());
    await admin.goto(adminLink);
    await admin.waitForSelector(".battle-screen, .room");
    await admin.keyboard.press("Escape");
    await admin
      .getByRole("button", { name: "Parar batalha" })
      .click({ timeout: 10_000 });
    await ana.waitForSelector(".room-next", { timeout: 10_000 });
    await sleep(4000);
    const before = await bannerSeconds(ana);
    // D32: "Jogar" restarts the countdown.
    await ana.getByRole("button", { name: "Jogar" }).click();
    await waitUntil(async () => (await bannerSeconds(ana)) > before, 5000);
    const after = await bannerSeconds(ana);
    check(
      'the countdown restarts on "Jogar"',
      before <= 12 && after >= 14,
      `${before} s, then ${after} s`,
    );
    check(
      "Alternar DNA, on",
      await ana.locator(".room-check input").isChecked(),
    );
    await shot(ana, "countdown");
    await ana.waitForSelector(".battle-screen", { timeout: 30_000 });
    check("the room started its battle", true);
    // Some input, so Ana is not sent back to watching (D21).
    await ana.keyboard.down("ArrowRight");
    await sleep(600);
    await ana.keyboard.up("ArrowRight");
    await shot(ana, "battle");

    // D27 on a phone that watches.
    const biaContext = await phone();
    const bia = await biaContext.newPage();
    await enter(bia, "Bia");
    await bia.waitForSelector(".battle-screen", { timeout: 10_000 });
    await sleep(1000);
    const fit = await bia.evaluate(() => {
      const main = document.querySelector(".battle-main") as HTMLElement;
      const arena = document
        .querySelector(".battle-arena")!
        .getBoundingClientRect();
      return {
        inner: main.scrollHeight - main.clientHeight,
        bottom: Math.round(arena.bottom),
        height: window.innerHeight,
      };
    });
    check(
      "phone: no inner scroll on the arena",
      fit.inner <= 1,
      `${fit.inner} px`,
    );
    check(
      "phone: the arena within the visible height",
      fit.bottom <= fit.height,
      `${fit.bottom} of ${fit.height}`,
    );
    await shot(bia, "phone-battle");
    const selectable = await bia.evaluate(
      () =>
        getComputedStyle(document.querySelector(".battle-arena")!).userSelect,
    );
    check(
      "phone: the arena selects nothing (D26)",
      selectable === "none",
      selectable,
    );

    // D22: the admin expels Bia.
    await admin
      .locator(".room-players li", { hasText: "Bia" })
      .getByRole("button", { name: "expulsar" })
      .click();
    await bia.waitForSelector("text=Você foi removido desta sala.", {
      timeout: 10_000,
    });
    check("expelled: the removed screen", true);
    await shot(bia, "phone-removed");
    await shot(admin, "admin");

    // D29: a phone entering during the result lands in the room.
    const ended = await waitUntil(
      async () => (await ana.locator(".room-verdict").count()) > 0,
      BATTLE_TIMEOUT_MS,
      500,
    );
    check("the battle ended", ended);
    // D33: the result's banner, its parts under it.
    const parts = await ana
      .locator(".room-end .room-next span")
      .innerText({ timeout: 5000 })
      .catch(() => "");
    check(
      "the result's banner and its parts",
      /^\(placar \d+ s \+ preparo 15 s\)$/.test(parts),
      parts,
    );
    await shot(ana, "result-banner");
    const caioContext = await phone();
    const caio = await caioContext.newPage();
    await enter(caio, "Caio");
    await sleep(1500);
    check(
      "entering during the result: the room",
      (await caio.locator(".battle-screen").count()) === 0 &&
        (await caio.locator(".room").count()) === 1,
    );
    await shot(caio, "phone-room-during-result");
    const back = ana.locator(".battle-result .battle-hint");
    if ((await back.count()) > 0) {
      const seconds = Number(
        /(\d+)\s*s/.exec(await back.innerText())?.[1] ?? "-1",
      );
      check(
        "the result's counter",
        seconds >= 0 && seconds <= 45,
        `${seconds} s`,
      );
    }
    // Back in the room, the next countdown.
    await ana.waitForSelector(".room .room-next", { timeout: 60_000 });
    check("back to the room, the next countdown", true);

    // D28: the session as a phone's feed, the card on screen playing.
    await caio.getByRole("button", { name: "Sessão", exact: true }).click();
    await caio.waitForSelector(".session-card", { timeout: 15_000 });
    const playing = await waitUntil(
      async () => (await caio.locator(".session-preview").count()) > 0,
      10_000,
    );
    check("phone: the card on screen plays its preview (D28)", playing);
    // A cover loads once its card nears the screen (bots' battles, D31).
    const covered = await waitUntil(
      async () => (await caio.locator(".session-cover svg").count()) > 0,
      10_000,
    );
    check("the card's cover, loaded near the screen", covered);
    const card = await caio.evaluate(() => {
      const li = document
        .querySelector(".session-cards li")!
        .getBoundingClientRect();
      return { height: Math.round(li.height), screen: window.innerHeight };
    });
    check(
      "phone: a card a screen",
      card.height >= card.screen * 0.8,
      `${card.height} of ${card.screen}`,
    );
    await shot(caio, "phone-session");
  } catch (error) {
    check("the run", false, (error as Error).message.split("\n")[0]!);
  } finally {
    await browser.close();
    child.kill();
  }
  const failed = checks.filter((c) => !c.ok);
  const lines = [
    "# Open room smoke",
    "",
    `${checks.length - failed.length} of ${checks.length} checks passed.`,
    "",
    "| Check | Result |",
    "|---|---|",
    ...checks.map(
      (c) =>
        `| ${c.name} | ${c.ok ? "ok" : "**FAIL**"}${c.detail ? ` (${c.detail})` : ""} |`,
    ),
    "",
  ];
  writeFileSync(`${outDir}/smoke.md`, lines.join("\n"));
  console.log(`report and screenshots in ${outDir}`);
  process.exit(failed.length === 0 ? 0 : 1);
}

/** The banner's seconds on a page, or -1 without one. */
async function bannerSeconds(page: Page): Promise<number> {
  const text = await page
    .locator(".room-next strong")
    .innerText({ timeout: 1000 })
    .catch(() => "");
  return Number(/(\d+) s/.exec(text)?.[1] ?? "-1");
}

await main();
