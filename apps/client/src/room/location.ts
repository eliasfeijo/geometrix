// The room in the page's URL and the browser's storage (M2 combat mode plan
// sections 6 and 7.1): ?room=<code> opens a room; the token that brings one
// back as the same player (V-3) is kept per code, and per "slot" (?slot=2) so
// several tabs of one browser can be different players. A link may hand a
// token over in the fragment (#token=…), as `npm run dev:multi` does.

import type { KeyValueStore } from "../session.ts";

const PREFIX = "geometrix:room:";

/** A room code as stored and sent: the server takes any case. */
const CODE = /^[0-9A-Za-z]{1,32}$/;

/** The room the URL asks for: ?room=<code>. */
export function roomOf(search: string): string | null {
  const code = new URLSearchParams(search).get("room");
  return code !== null && CODE.test(code) ? code.toUpperCase() : null;
}

/** The URL search of a room, keeping the slot. */
export function locationForRoom(code: string, slot: string): string {
  const params = new URLSearchParams({ room: code });
  if (slot !== "") params.set("slot", slot);
  return `?${params.toString()}`;
}

/** The link to share: the room only, no slot. */
export function roomLink(
  location: Pick<Location, "origin" | "pathname">,
  code: string,
): string {
  return `${location.origin}${location.pathname}?room=${code}`;
}

/** "K7Q2 M9XA 4T3B": the code in groups of four. */
export function codeText(code: string): string {
  return code.match(/.{1,4}/g)?.join(" ") ?? code;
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
