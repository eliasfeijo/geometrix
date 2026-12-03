// The tally of the battle on screen (D49). A screen that saw the battle from
// its start has it; one that came in later replays the stored log once the
// battle ended. A training stores none.

import { useEffect, useState } from "preact/hooks";
import type { Tally } from "./breakdown.ts";
import { useRoom } from "./context.ts";
import { sessionRecords } from "./session/records.ts";
import { replayTally } from "./session/replay.ts";
import type { RoomScreen } from "./store.ts";

export function useTally(screen: RoomScreen): Tally | null {
  const { code, token } = useRoom();
  const [stored, setStored] = useState<Tally | null>(null);
  const missing = screen.tally === null && !screen.training;
  useEffect(() => {
    if (!missing) return;
    let live = true;
    sessionRecords.record(code, screen.battle, token).then(
      (record) => {
        if (live) setStored(replayTally(record.log));
      },
      // Without it the table only has no cards.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [missing, code, token, screen.battle]);
  return screen.tally ?? stored;
}
