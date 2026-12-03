// The session's screens (M2 combat mode spec S-1..S-5, D34): the cards, or a
// battle's replay when one is open; over both, while a battle runs, the
// notice that offers to watch it (D44).

import type { SessionPagesProps } from "./live.ts";
import { PlayerScreen } from "./player-screen.tsx";
import { SessionScreen } from "./session-screen.tsx";
import "../room.css";
import "./session.css";

export function SessionPages(props: SessionPagesProps) {
  return (
    <div class="session">
      {props.place.battle === null ? (
        <SessionScreen {...props} />
      ) : (
        <PlayerScreen {...props} n={props.place.battle} />
      )}
    </div>
  );
}

/** D44: shown to whoever stayed here while a battle runs. */
export function RunningNotice({ live, onRoom }: SessionPagesProps) {
  if (live?.running !== true) return null;
  return (
    <p class="session-running" role="status">
      Batalha em andamento <button onClick={onRoom}>assistir</button>
    </p>
  );
}
