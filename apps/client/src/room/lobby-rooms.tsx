// The lobby's rooms (M2 combat mode spec D53): the open ones, to enter, and
// the closed ones with battles, to see their session and replays.

import type { RoomSummary } from "@geometrix/protocol";
import { useEffect, useState } from "preact/hooks";
import { listRooms } from "./api.ts";
import { roomLabel } from "./location.ts";
import { roomCounts, roomState } from "./texts.ts";

export function LobbyRooms(props: {
  /** How often the list is asked for again, ms. */
  refreshMs: number;
  onRoom(code: string): void;
  onSession(code: string): void;
}) {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);
  useEffect(() => {
    let live = true;
    const refresh = () =>
      listRooms().then(
        (r) => {
          if (live) setRooms(r.rooms);
        },
        // The worlds' list already says the server is away.
        () => {},
      );
    void refresh();
    const timer = window.setInterval(() => void refresh(), props.refreshMs);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, []);
  return (
    <section class="worlds">
      <h2>Salas</h2>
      {rooms === null && <p class="muted">Carregando…</p>}
      {rooms?.length === 0 && <p class="muted">Nenhuma sala ainda.</p>}
      <div class="lobby-rooms">
        {rooms?.map((room) => (
          <article key={room.code} class="panel">
            <div class="world-head">
              <strong>Sala {roomLabel(room.code, room.title)}</strong>
              {room.title !== null && <code class="muted">{room.code}</code>}
              <span class="muted">{roomCounts(room)}</span>
              <span
                class={`status status-${room.closedAt === null ? "running" : "ended"}`}
              >
                {roomState(room)}
              </span>
            </div>
            <div class="world-actions">
              {room.closedAt === null && (
                <button onClick={() => props.onRoom(room.code)}>Entrar</button>
              )}
              {room.battles > 0 && (
                <button onClick={() => props.onSession(room.code)}>
                  Ver sessão
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
