// The room's page (M2 combat mode spec U-2..U-4; plan section 7): its socket
// and state, the room's screen, and the battle screen while one is on.

import { useEffect, useState } from "preact/hooks";
import {
  browserRoomDeps,
  RoomConnection,
  roomSocketUrl,
  type RoomFatal,
} from "./connection.ts";
import { RoomBattleScreen } from "./battle-screen.tsx";
import { RoomContext, type Room } from "./context.ts";
import { Notices } from "./notices.tsx";
import { RoomScreen } from "./room-screen.tsx";
import { RoomControl, RoomStore } from "./store.ts";
import "./room.css";

/** Time to read the notice before a reload for a new protocol version. */
const RELOAD_MS = 2000;

type Props = {
  code: string;
  token: string;
  onLeave(): void;
  onFatal(reason: Exclude<RoomFatal, "outdated">): void;
};

export function RoomPage({ code, token, onLeave, onFatal }: Props) {
  const [room, setRoom] = useState<Room | null>(null);

  useEffect(() => {
    const store = new RoomStore();
    const connection = new RoomConnection(
      roomSocketUrl(window.location, code, token),
      {
        message: (m) => store.receive(m, performance.now()),
        status: (s) => store.setStatus(s),
        fatal: (reason) => {
          if (reason !== "outdated") return onFatal(reason);
          store.notify(
            "O servidor foi atualizado. Recarregando…",
            performance.now(),
          );
          window.setTimeout(() => window.location.reload(), RELOAD_MS);
        },
      },
      browserRoomDeps,
    );
    const control = new RoomControl(store, connection, () => performance.now());
    setRoom({ code, token, store, control, leave: onLeave });
    return () => connection.close();
  }, [code, token]);

  if (room === null) return null;
  return (
    <RoomContext.Provider value={room}>
      <RoomBody room={room} />
      <Notices />
    </RoomContext.Provider>
  );
}

function RoomBody({ room }: { room: Room }) {
  const view = room.store.room.value;
  if (view === null) {
    return <p class="room-loading muted">Conectando à sala…</p>;
  }
  const screen = room.store.screen.value;
  return screen === null ? (
    <RoomScreen />
  ) : (
    <RoomBattleScreen screen={screen} />
  );
}
