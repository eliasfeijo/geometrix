// The link preview (M2 friends' playtest spec D30): the client's index.html
// as the server sends it, with the absolute image and address, and a room's
// name for a room's link that a visitor may reach.

import { copyFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { shareTags } from "../src/share.ts";
import { testApp } from "./helpers.ts";

const INDEX = new URL("../../client/index.html", import.meta.url);

/** A built client of one page: the source index.html. */
function staticDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "geo-share-"));
  copyFileSync(INDEX, join(dir, "index.html"));
  return dir;
}

let close: (() => Promise<void>) | null = null;
afterEach(async () => {
  await close?.();
  close = null;
});

const tag = (html: string, name: string) =>
  new RegExp(`<meta\\s+(?:property|name)="${name}"\\s+content="([^"]*)"`).exec(
    html,
  )?.[1];

async function page(base: string, path: string, headers = {}) {
  const res = await fetch(base + path, { headers });
  return res.text();
}

describe("the link preview", () => {
  test("the lobby: the game's text, the image at the visitor's address", async () => {
    const t = await testApp({ staticDir: staticDir() });
    close = t.app.close;
    const html = await page(t.base, "/", {
      "x-forwarded-proto": "https",
      "x-forwarded-host": "abc.trycloudflare.com",
    });
    expect(tag(html, "og:title")).toBe("geometrix");
    expect(tag(html, "og:image")).toBe("https://abc.trycloudflare.com/og.png");
    expect(tag(html, "og:url")).toBe("https://abc.trycloudflare.com/");
    expect(tag(html, "twitter:card")).toBe("summary_large_image");
  });

  test("a room's link: its name; a closed or unknown one: the game's", async () => {
    const t = await testApp({ staticDir: staticDir() });
    close = t.app.close;
    const created = await t.post("/api/rooms", {
      name: "Ana",
      room: { title: "Noite <dos> amigos", slug: "noite" },
    });
    expect(created.status).toBe(201);
    const html = await page(t.base, "/?room=noite");
    expect(tag(html, "og:title")).toBe(
      "Sala Noite &lt;dos&gt; amigos · geometrix",
    );
    expect(html).toContain(
      "<title>Sala Noite &lt;dos&gt; amigos · geometrix</title>",
    );
    expect(tag(html, "og:description")).toContain("sala de combate");
    expect(tag(html, "og:image")).toMatch(
      /^http:\/\/127\.0\.0\.1:\d+\/og\.png$/,
    );
    expect(tag(await page(t.base, "/?room=nada"), "og:title")).toBe(
      "geometrix",
    );
  });

  test("the open mode: the open room's, no other room's", async () => {
    const dir = staticDir();
    const before = await testApp({ staticDir: dir });
    await before.post("/api/rooms", {
      name: "Ana",
      room: { title: "Velha", slug: "velha" },
    });
    const store = before.store;
    await before.app.close();
    const t = await testApp(
      { staticDir: dir, openRoom: { title: "Sala Aberta", admin: "Admin" } },
      store,
    );
    close = t.app.close;
    const open = await page(t.base, "/?room=sala-aberta");
    expect(tag(open, "og:title")).toBe("Sala Aberta · geometrix");
    expect(tag(open, "og:description")).toContain("começam sozinhas");
    expect(tag(await page(t.base, "/?room=velha"), "og:title")).toBe(
      "geometrix",
    );
  });

  test("a forged host gives no absolute address", () => {
    const html =
      '<meta property="og:image" content="/og.png" />\n<meta property="og:type" content="website" />';
    const out = shareTags(html, {
      origin: null,
      path: "/",
      title: "t",
      description: "d",
    });
    expect(out).toContain('content="/og.png"');
    expect(out).not.toContain("og:url");
  });
});
