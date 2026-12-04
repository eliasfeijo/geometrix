#!/usr/bin/env node
// node scripts/capture/og-image.ts: the link preview image (Open Graph,
// 1200x630) that apps/client/public/og.png holds, drawn with the game's own
// shapes and font in a headless Chromium (Playwright). Run it again after
// changing the drawing below, and commit the PNG.

import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { ROOT } from "./shared.ts";

const WIDTH = 1200;
const HEIGHT = 630;
// Inline: a page from setContent cannot read file:// URLs.
const font = `data:font/woff2;base64,${readFileSync(
  new URL("apps/client/src/fonts/chakra-petch-latin-600-normal.woff2", ROOT),
).toString("base64")}`;
const out = new URL("apps/client/public/og.png", ROOT).pathname;

// The lobby's colors (styles.css): the background, the panels, the text and
// the two teams.
const BG = "#111317";
const GRID = "#1a1d23";
const TEXT = "#e6e8ec";
const MUTED = "#8b92a1";
const BLUE = "#4ea8ff";
const ORANGE = "#ff8c42";

/** The arena's cells, faint, as the battle draws them. */
function grid(): string {
  const lines: string[] = [];
  for (let x = 0; x <= WIDTH; x += 30)
    lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${HEIGHT}" />`);
  for (let y = 0; y <= HEIGHT; y += 30)
    lines.push(`<line x1="0" y1="${y}" x2="${WIDTH}" y2="${y}" />`);
  return `<g stroke="${GRID}" stroke-width="1">${lines.join("")}</g>`;
}

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${BG}" />
  ${grid()}
  <g fill="none" stroke-width="14" stroke-linejoin="round">
    <rect x="345" y="95" width="150" height="150" stroke="${BLUE}" />
    <polygon points="600,90 685,245 515,245" stroke="${TEXT}" />
    <circle cx="780" cy="170" r="76" stroke="${ORANGE}" />
  </g>
  <text x="600" y="420" text-anchor="middle" fill="${TEXT}"
    font-family="Chakra Petch" font-weight="600" font-size="128">geometrix</text>
  <text x="600" y="500" text-anchor="middle" fill="${MUTED}"
    font-family="Chakra Petch" font-weight="600" font-size="38">batalhas em tempo real, só com formas</text>
</svg>`;

const html = `<!doctype html>
<style>
  @font-face { font-family: "Chakra Petch"; font-weight: 600; src: url("${font}"); }
  html, body { margin: 0; background: ${BG}; }
</style>
${svg}`;

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: WIDTH, height: HEIGHT },
});
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out });
await browser.close();
console.log(`wrote ${out}`);
