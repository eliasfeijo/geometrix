// The open mode (M2 friends' playtest spec section 11, D14, D20): the server
// hosts one open room, which it creates at its start, or reopens by its
// address after a restart, and gives the owner a new admin link each time.
// Visitors enter only that room, within its caps.

import type { IncomingMessage } from "node:http";
import { isRoomSlug, roomSlug } from "@geometrix/protocol";
import { isRefusal } from "./model.ts";
import type { RoomHost } from "./room.ts";
import type { Rooms } from "./rooms.ts";

export class OpenRoomError extends Error {}

/**
 * The open room named `title`, its admin `admin`, hosted with a new admin
 * token (`hash` of `token`); every other hosted room stops being open.
 */
export function hostOpenRoom(
  rooms: Rooms,
  spec: { title: string; admin: string },
  token: { hash: string },
): RoomHost {
  const slug = roomSlug(spec.title);
  if (!isRoomSlug(slug)) {
    throw new OpenRoomError(
      `GEO_OPEN_ROOM "${spec.title}" makes no room address: use letters and numbers`,
    );
  }
  for (const host of rooms.all) if (host.code !== slug) host.setOpen(false);
  let host = rooms.find(slug);
  if (host !== undefined && host.model.open !== true) {
    throw new OpenRoomError(
      `GEO_OPEN_ROOM: the address ${slug} is an ordinary room's: pick another name`,
    );
  }
  if (host === undefined) {
    const created = rooms.create(spec.admin, token.hash, {
      title: spec.title,
      slug,
    });
    if (created === "slugTaken") {
      throw new OpenRoomError(
        `GEO_OPEN_ROOM: the address ${slug} belonged to a closed room: pick another name`,
      );
    }
    if (isRefusal(created) || created === "invalidSlug") {
      throw new OpenRoomError(
        `GEO_OPEN_ROOM: cannot create the room (${created}); GEO_OPEN_ADMIN must be 1-32 characters`,
      );
    }
    host = created;
  } else {
    host.resetAdminToken(token.hash);
  }
  host.setOpen(true);
  return host;
}

/** The visitor's address: Cloudflare's header through the tunnel, else the socket's. */
export function visitorAddress(req: IncomingMessage): string {
  const forwarded = req.headers["cf-connecting-ip"];
  if (typeof forwarded === "string" && forwarded !== "") return forwarded;
  return req.socket.remoteAddress ?? "?";
}

/** D20: at most `perMinute` new players per address in any 60 s. */
export class JoinLimiter {
  private readonly joins = new Map<string, number[]>();
  private readonly perMinute: number;
  private readonly now: () => number;

  constructor(perMinute: number, now: () => number) {
    this.perMinute = perMinute;
    this.now = now;
  }

  /** Counts a join from `address`, or returns false when over the cap. */
  take(address: string): boolean {
    const now = this.now();
    const recent = (this.joins.get(address) ?? []).filter(
      (t) => now - t < 60_000,
    );
    if (recent.length >= this.perMinute) {
      this.joins.set(address, recent);
      return false;
    }
    recent.push(now);
    this.joins.set(address, recent);
    // Forget addresses with nothing recent, so the map does not grow.
    if (this.joins.size > 10_000) {
      for (const [a, times] of this.joins) {
        if (times.every((t) => now - t >= 60_000)) this.joins.delete(a);
      }
    }
    return true;
  }
}
