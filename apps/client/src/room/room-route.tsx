// What ?room=<code> shows (M2 combat mode plan section 7.1): the room when a
// token is stored for it (V-3), else the name's form; and why a room cannot
// be entered. With &session, the session screen or a replay (7.6, 7.7): inside
// the room while one is in it, read-only without a token or once the room
// closed (S-5), since the server answers those from its store.

import { useState } from "preact/hooks";
import { RoomEntry, RoomShell } from "./entry.tsx";
import {
  clearRoomToken,
  loadRoomToken,
  type SessionPlace,
} from "./location.ts";
import { RoomPage } from "./room-page.tsx";
import type { RoomFatal } from "./connection.ts";
import { SessionPages } from "./session/session-pages.tsx";
import { roomHttpText } from "./texts.ts";

type Props = {
  code: string;
  slot: string;
  session: SessionPlace | null;
  onSession(battle: number | null): void;
  /** To the room itself; `replace` leaves no history entry behind. */
  onRoom(replace?: boolean): void;
  onLeave(): void;
};

export function RoomRoute(props: Props) {
  const { code, slot, session, onSession, onRoom, onLeave } = props;
  const storage = window.localStorage;
  const [token, setToken] = useState(() => loadRoomToken(storage, slot, code));
  const [gone, setGone] = useState<
    "unknownRoom" | "roomClosed" | "removed" | null
  >(null);
  const [message, setMessage] = useState<string | null>(null);

  const fatal = (reason: Exclude<RoomFatal, "outdated">) => {
    if (reason !== "unauthorized") {
      setGone(reason);
      return;
    }
    clearRoomToken(storage, slot, code);
    setMessage(roomHttpText("unauthorized"));
    setToken(null);
  };

  const readOnly = session !== null && (gone !== null || token === null);
  if (readOnly) {
    return (
      <SessionPages
        code={code}
        token={token}
        place={session}
        live={null}
        onSession={onSession}
        onRoom={() => onRoom()}
      />
    );
  }
  if (gone !== null) {
    return (
      <RoomShell code={code} onLeave={onLeave}>
        <p class="error">{roomHttpText(gone)}</p>
        {gone === "roomClosed" && (
          <p>
            <button onClick={() => onSession(null)}>Ver a sessão</button>
          </p>
        )}
      </RoomShell>
    );
  }
  if (token === null) {
    return (
      <RoomEntry
        code={code}
        slot={slot}
        message={message}
        onJoined={(joined) => {
          setMessage(null);
          setToken(joined);
        }}
        onSession={() => onSession(null)}
        onLeave={onLeave}
      />
    );
  }
  return (
    <RoomPage
      key={token}
      code={code}
      token={token}
      session={session}
      onSession={onSession}
      onRoom={onRoom}
      onLeave={onLeave}
      onFatal={fatal}
    />
  );
}
