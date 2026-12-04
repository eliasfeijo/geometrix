// The open room's next start as a banner (M2 friends' playtest spec D33): at
// the top of the room's screen and of a battle's result, the seconds to the
// next battle, and while the result shows, its time left plus the start's
// delay.

import { useNow } from "../battle/use-now.ts";
import { useRoom, useRoomView } from "./context.ts";
import { nextBattleText } from "./open-room.ts";

export function NextBattleBanner() {
  const { store } = useRoom();
  const room = useRoomView();
  const at = store.autoStartAt.value;
  const now = useNow(at !== null);
  if (room === null || at === null || !room.view.open) return null;
  const { title, parts } = nextBattleText(
    at,
    now,
    room.info.startDelayMs,
    room.view.phase === "result",
  );
  return (
    <div class="room-next" role="status">
      <strong>{title}</strong>
      {parts !== null && <span>{parts}</span>}
    </div>
  );
}
