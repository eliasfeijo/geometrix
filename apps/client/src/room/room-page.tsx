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
import type { SessionPlace } from "./location.ts";
import { Notices } from "./notices.tsx";
import { RoomScreen } from "./room-screen.tsx";
import { SessionPages } from "./session/session-pages.tsx";
import { playsIn, RoomControl, RoomStore } from "./store.ts";
import "./room.css";

/** Time to read the notice before a reload for a new protocol version. */
const RELOAD_MS = 2000;

type Props = {
  code: string;
  token: string;
  session: SessionPlace | null;
  onSession(battle: number | null): void;
  onRoom(replace?: boolean): void;
  onLeave(): void;
  onFatal(reason: Exclude<RoomFatal, "outdated">): void;
};

export function RoomPage(props: Props) {
  const { code, token, onLeave, onFatal, onSession } = props;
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
    setRoom({
      code,
      token,
      store,
      control,
      leave: onLeave,
      openSession: onSession,
    });
    return () => connection.close();
  }, [code, token]);

  if (room === null) return null;
  return (
    <RoomContext.Provider value={room}>
      <RoomBody
        room={room}
        session={props.session}
        onSession={onSession}
        onRoom={props.onRoom}
      />
      <Notices />
    </RoomContext.Provider>
  );
}

function RoomBody({
  room,
  session,
  onSession,
  onRoom,
}: {
  room: Room;
} & Pick<Props, "session" | "onSession" | "onRoom">) {
  const view = room.store.room.value;
  const info = room.store.info.value;
  const screen = room.store.screen.value;
  // D44: a battle one plays takes one from the session to it, and leaves one
  // in the room after it; anyone else stays.
  const taken = info !== null && playsIn(screen, info.playerId);
  const reviewing = session !== null;
  useEffect(() => {
    if (reviewing && taken) onRoom(true);
  }, [reviewing, taken]);
  if (view === null || info === null) {
    return <p class="room-loading muted">Conectando à sala…</p>;
  }
  if (session !== null && !taken) {
    return (
      <SessionPages
        code={room.code}
        token={room.token}
        place={session}
        live={{
          arenas: info.arenas,
          admin: view.admin === info.playerId,
          you: info.playerId,
          running: view.phase === "running",
          battles: view.battles,
          ticksPerSecond: view.params.tick.ticksPerSecond,
        }}
        onSession={onSession}
        onRoom={() => onRoom()}
      />
    );
  }
  return screen === null ? (
    <RoomScreen />
  ) : (
    <RoomBattleScreen screen={screen} />
  );
}
