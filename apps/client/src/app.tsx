// The screens: the lobby (list, create and join worlds, the combat mode's
// entry), the game, the replay and the combat mode's room. The URL says which
// (?world=3, ?room=<code>, plus ?slot=2 for another player in the same
// browser; ?replay=3 for a server world's replay). A replay file opened from
// the lobby lives only in memory. `npm run dev:multi` hands each tab its
// session in the fragment (#token=…), and a room's link may carry a token
// there too.

import { useEffect, useState } from "preact/hooks";
import { Game } from "./game.tsx";
import { Lobby } from "./lobby.tsx";
import { keepNetPanel } from "./net-panel.tsx";
import { LazyReplayScreen, type ReplaySource } from "./replay/lazy.tsx";
import {
  adoptRoomToken,
  locationForRoom,
  locationForSession,
  roomOf,
  sessionOf,
  type SessionPlace,
} from "./room/location.ts";
import { RoomRoute } from "./room/room-route.tsx";
import {
  clearSession,
  loadSession,
  locationFor,
  parseLocation,
  replayWorldOf,
  saveSession,
  sessionFromHash,
} from "./session.ts";

type Where = ReturnType<typeof parseLocation> & {
  replay: number | null;
  room: string | null;
  /** The room's session screen, or one of its replays. */
  session: SessionPlace | null;
};

function here(): Where {
  const search = window.location.search;
  return {
    ...parseLocation(search),
    replay: replayWorldOf(search),
    room: roomOf(search),
    session: sessionOf(search),
  };
}

/** Stores a session handed over in the fragment and clears it from the URL. */
function adoptSessionFromHash(): void {
  const { hash, search, pathname } = window.location;
  if (hash === "") return;
  const where = parseLocation(search);
  const room = roomOf(search);
  if (room !== null) {
    if (!adoptRoomToken(window.localStorage, where.slot, room, hash)) return;
  } else {
    const session = sessionFromHash(hash, where.worldId);
    if (session === null) return;
    saveSession(window.localStorage, where.slot, session);
  }
  window.history.replaceState(null, "", pathname + search);
}

export function App() {
  const [where, setWhere] = useState(() => {
    adoptSessionFromHash();
    return here();
  });
  const [file, setFile] = useState<ReplaySource | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const onPop = () => {
      setFile(null);
      setWhere(here());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (to: string, replace = false) => {
    const search = keepNetPanel(to, window.location.search);
    const url = search || window.location.pathname;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    setWhere(here());
  };
  const go = (worldId: number | null) =>
    navigate(locationFor(worldId, where.slot));
  const watch = (worldId: number) => {
    const params = new URLSearchParams(locationFor(null, where.slot));
    params.set("replay", String(worldId));
    navigate(`?${params.toString()}`);
  };
  const leaveReplay = () => {
    setFile(null);
    go(null);
  };

  if (where.room !== null) {
    return (
      <RoomRoute
        key={where.room}
        code={where.room}
        slot={where.slot}
        session={where.session}
        onSession={(battle) =>
          navigate(locationForSession(where.room!, where.slot, battle))
        }
        onRoom={(replace) =>
          navigate(locationForRoom(where.room!, where.slot), replace)
        }
        onLeave={() => go(null)}
      />
    );
  }
  if (file !== null) {
    return <LazyReplayScreen key="file" source={file} onLeave={leaveReplay} />;
  }
  if (where.replay !== null) {
    return (
      <LazyReplayScreen
        key={`world:${where.replay}`}
        source={{ kind: "world", worldId: where.replay }}
        onLeave={leaveReplay}
      />
    );
  }

  const session =
    where.worldId === null
      ? null
      : loadSession(window.localStorage, where.worldId, where.slot);

  if (session !== null) {
    return (
      <Game
        key={`${session.worldId}:${session.token}`}
        session={session}
        onLeave={() => go(null)}
        onReplay={() => watch(session.worldId)}
        onInvalid={(text) => {
          clearSession(window.localStorage, session.worldId, where.slot);
          setMessage(text);
          go(null);
        }}
      />
    );
  }
  return (
    <Lobby
      slot={where.slot}
      highlight={where.worldId}
      message={message}
      onEnter={(worldId) => {
        setMessage(null);
        go(worldId);
      }}
      onWatch={watch}
      onRoom={(code) => navigate(locationForRoom(code, where.slot))}
      onRoomSession={(code) => navigate(locationForSession(code, where.slot))}
      onReplayFile={(file) => {
        setMessage(null);
        setFile({ kind: "file", file });
      }}
    />
  );
}
