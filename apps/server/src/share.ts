// The link preview (M2 friends' playtest spec D30): the page's Open Graph tags
// as a shared link shows them. Chat apps read the HTML without running the
// client, so the server writes the absolute addresses (the image must be
// one) and, for a room's link, the room's name into index.html on its way
// out. Pure: the caller finds the room.

import type { IncomingMessage } from "node:http";

export type Share = {
  /** "https://host" as the visitor reached the server, or null. */
  origin: string | null;
  /** The page's path and query, for og:url. */
  path: string;
  title: string;
  description: string;
};

export const SHARE_DESCRIPTION =
  "Batalhas em tempo real no navegador, feitas só de formas.";

/** A room's preview: its name ("Sala Aberta", or "Sala <code>"), and what one does there. */
export function roomShare(
  name: string,
  open: boolean,
): Pick<Share, "title" | "description"> {
  return {
    title: `${name} · geometrix`,
    description: open
      ? "A sala aberta do geometrix: as batalhas começam sozinhas. Entre com um nome para assistir ou jogar."
      : "Uma sala de combate do geometrix. Entre com um nome para assistir ou jogar.",
  };
}

const HOST = /^[A-Za-z0-9.-]+(:\d{1,5})?$/;

/**
 * The origin the visitor used: the tunnel's (Cloudflare's forwarded proto
 * and host) or the request's own. Null for a host that is not a plain name.
 */
export function originOf(req: IncomingMessage): string | null {
  const first = (h: string | string[] | undefined) =>
    (Array.isArray(h) ? h[0] : h)?.split(",")[0]?.trim();
  const host = first(req.headers["x-forwarded-host"]) ?? req.headers.host;
  if (host === undefined || !HOST.test(host)) return null;
  const proto =
    first(req.headers["x-forwarded-proto"]) === "https" ? "https" : "http";
  return `${proto}://${host}`;
}

function escape(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** index.html with the share's tags; tags it lacks are left alone. */
export function shareTags(html: string, share: Share): string {
  const meta = (attr: string, name: string, value: string) => (page: string) =>
    page.replace(
      new RegExp(`(<meta\\s+${attr}="${name}"\\s+content=")[^"]*(")`),
      (_, open: string, close: string) => `${open}${escape(value)}${close}`,
    );
  const steps = [
    meta("property", "og:title", share.title),
    meta("property", "og:description", share.description),
    meta("name", "description", share.description),
    (page: string) =>
      page.replace(
        /<title>[^<]*<\/title>/,
        `<title>${escape(share.title)}</title>`,
      ),
  ];
  if (share.origin !== null) {
    const origin = share.origin;
    steps.push(meta("property", "og:image", `${origin}/og.png`));
    steps.push((page) =>
      page.replace(
        /(<meta\s+property="og:type")/,
        `<meta property="og:url" content="${escape(origin + share.path)}" />\n    $1`,
      ),
    );
  }
  return steps.reduce((page, step) => step(page), html);
}
