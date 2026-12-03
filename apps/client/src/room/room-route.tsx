// What ?room=<code> shows (M2 combat mode plan section 7.1): the room when a
// token is stored for it (V-3), else the name's form; and why a room cannot
// be entered.

import { useState } from "preact/hooks";
import { RoomEntry, RoomShell } from "./entry.tsx";
import { clearRoomToken, loadRoomToken } from "./location.ts";
import { RoomPage } from "./room-page.tsx";
import type { RoomFatal } from "./connection.ts";
import { roomHttpText } from "./texts.ts";

type Props = { code: string; slot: string; onLeave(): void };

export function RoomRoute({ code, slot, onLeave }: Props) {
  const storage = window.localStorage;
  const [token, setToken] = useState(() => loadRoomToken(storage, slot, code));
  const [gone, setGone] = useState<"unknownRoom" | "roomClosed" | null>(null);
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

  if (gone !== null) {
    return (
      <RoomShell code={code} onLeave={onLeave}>
        <p class="error">{roomHttpText(gone)}</p>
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
        onLeave={onLeave}
      />
    );
  }
  return (
    <RoomPage
      key={token}
      code={code}
      token={token}
      onLeave={onLeave}
      onFatal={fatal}
    />
  );
}
