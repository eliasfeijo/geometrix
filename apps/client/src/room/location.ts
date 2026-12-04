// The room in the page's URL and the browser's storage (M2 combat mode plan
// sections 6 and 7.1): ?room=<code> opens a room; the token that brings one
// back as the same player (V-3) is kept per code, and per "slot" (?slot=2) so
// several tabs of one browser can be different players. A link may hand a
// token over in the fragment (#token=…), as `npm run dev:multi` does.

import { canonicalRoomCode, isRandomCode } from "@geometrix/protocol";
import type { KeyValueStore } from "../session.ts";

const PREFIX = "geometrix:room:";

/** A room code as the URL may carry it: any case. */
const CODE = /^[0-9A-Za-z-]{1,48}$/;

/** The room the URL asks for: ?room=<code>. */
export function roomOf(search: string): string | null {
  const code = new URLSearchParams(search).get("room");
  return code !== null && CODE.test(code) ? canonicalRoomCode(code) : null;
}

/** The URL search of a room, keeping the slot. */
export function locationForRoom(code: string, slot: string): string {
  const params = new URLSearchParams({ room: code });
  if (slot !== "") params.set("slot", slot);
  return `?${params.toString()}`;
}

/** The session screen the URL asks for, with the battle its player opens. */
export type SessionPlace = { battle: number | null };

/** ?room=<code>&session[&battle=<n>] (plan 7.6, 7.7); null without. */
export function sessionOf(search: string): SessionPlace | null {
  const params = new URLSearchParams(search);
  if (!params.has("session")) return null;
  const n = Number(params.get("battle"));
  return { battle: Number.isSafeInteger(n) && n > 0 ? n : null };
}

/** The URL search of a room's session, or of one of its battles' replay. */
export function locationForSession(
  code: string,
  slot: string,
  battle: number | null = null,
): string {
  const replay = battle === null ? "" : `&battle=${battle}`;
  return `${locationForRoom(code, slot)}&session${replay}`;
}

/** The link to share: the room only, no slot. */
export function roomLink(
  location: Pick<Location, "origin" | "pathname">,
  code: string,
): string {
  return `${location.origin}${location.pathname}?room=${code}`;
}

/**
 * "K7Q2 M9XA 4T3B": a random code in groups of four; an address chosen for a
 * room as it is.
 */
export function codeText(code: string): string {
  if (!isRandomCode(code)) return code;
  return code.match(/.{1,4}/g)?.join(" ") ?? code;
}

/** What a room goes by: its name, else its code. */
export function roomLabel(code: string, title: string | null): string {
  return title ?? codeText(code);
}

/**
 * "Sala <label>", as the bar, the lobby and the session name a room; a title
 * that already says "Sala" is not said twice ("Sala Aberta").
 */
export function roomName(code: string, title: string | null): string {
  const label = roomLabel(code, title);
  return /^sala\s/i.test(label) ? label : `Sala ${label}`;
}

const keyOf = (code: string, slot: string) => `${PREFIX}${slot}:${code}`;

// Storage can throw (private windows, blocked site data): treat it as empty.
export function loadRoomToken(
  storage: KeyValueStore,
  slot: string,
  code: string,
): string | null {
  try {
    return storage.getItem(keyOf(code, slot));
  } catch {
    return null;
  }
}

export function saveRoomToken(
  storage: KeyValueStore,
  slot: string,
  code: string,
  token: string,
): void {
  try {
    storage.setItem(keyOf(code, slot), token);
  } catch {
    // The token lasts until the tab closes.
  }
}

export function clearRoomToken(
  storage: KeyValueStore,
  slot: string,
  code: string,
): void {
  try {
    storage.removeItem(keyOf(code, slot));
  } catch {
    // Nothing stored.
  }
}

/** Stores the token a room's link hands over in the fragment. */
export function adoptRoomToken(
  storage: KeyValueStore,
  slot: string,
  code: string,
  hash: string,
): boolean {
  const token = new URLSearchParams(hash.replace(/^#/, "")).get("token");
  if (token === null || token === "") return false;
  saveRoomToken(storage, slot, code, token);
  return true;
}

/** The name sent for what was typed: "convidado" when empty (plan 7.1). */
export function guestName(typed: string): string {
  return typed.trim() === "" ? "convidado" : typed.trim();
}
