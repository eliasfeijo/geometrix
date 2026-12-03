// What the room's screens share.

import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type { RoomControl, RoomInfo, RoomStore } from "./store.ts";
import type { RoomView } from "@geometrix/protocol";

export type Room = {
  code: string;
  token: string;
  store: RoomStore;
  control: RoomControl;
  /** Back to the start page. */
  leave(): void;
  /** The session screen (null), or a battle's replay (plan 7.6, 7.7). */
  openSession(battle: number | null): void;
};

export const RoomContext = createContext<Room | null>(null);

export function useRoom(): Room {
  const room = useContext(RoomContext);
  if (room === null) throw new Error("no room");
  return room;
}

/** The room, once the welcome came: its view, what it said once and oneself. */
export function useRoomView(): {
  view: RoomView;
  info: RoomInfo;
  me: RoomView["players"][number];
  admin: boolean;
} | null {
  const { store } = useRoom();
  const view = store.room.value;
  const info = store.info.value;
  if (view === null || info === null) return null;
  const me = view.players.find((p) => p.id === info.playerId);
  if (me === undefined) return null;
  return { view, info, me, admin: view.admin === me.id };
}
