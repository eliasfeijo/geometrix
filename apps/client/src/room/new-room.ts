// The lobby's form for a new room (M2 combat mode spec D54): the address
// follows the name as it is typed, until it is typed itself; emptied, it
// follows the name again.

import { roomSlug } from "@geometrix/protocol";

export type NewRoom = { title: string; slug: string; own: boolean };

export const NEW_ROOM: NewRoom = { title: "", slug: "", own: false };

export function titled(room: NewRoom, title: string): NewRoom {
  return { ...room, title, slug: room.own ? room.slug : roomSlug(title) };
}

export function addressed(room: NewRoom, typed: string): NewRoom {
  if (typed === "") {
    return { ...room, own: false, slug: roomSlug(room.title) };
  }
  // A hyphen being typed at the end stays until the next character.
  const slug = typed.toLowerCase().replace(/[\s_]+/g, "-");
  return { ...room, own: true, slug };
}

/** What to ask the server for; null for a room with no name. */
export function wantedRoom(
  room: NewRoom,
): { title: string; slug: string } | null {
  const title = room.title.trim();
  return title === "" ? null : { title, slug: room.slug.replace(/-+$/, "") };
}
