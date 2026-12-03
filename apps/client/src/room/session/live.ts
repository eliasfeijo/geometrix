// What the session screens know of the room while one is in it; null on a
// read-only session (S-5).

import type { RoomArena } from "@geometrix/protocol";

export type SessionLive = {
  arenas: RoomArena[];
  admin: boolean;
  /** The viewer's player. */
  you: number;
  /** A battle is running (D44's notice). */
  running: boolean;
  /** The room's scored battles: the list is read again when it changes. */
  battles: number;
  ticksPerSecond: number;
};

export type SessionPagesProps = {
  code: string;
  token: string | null;
  place: { battle: number | null };
  live: SessionLive | null;
  /** The session screen (null), or a battle's replay. */
  onSession(battle: number | null): void;
  /** To the room, or its entry. */
  onRoom(): void;
};
