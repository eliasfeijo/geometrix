// A card's preview while the mouse is over it (M2 combat mode spec S-2; plan
// section 7.6, note 3): the battle from its start at the preview speed, inside
// the cover, with no HUD; it stays on its last state if the mouse stays.

import { useEffect, useState } from "preact/hooks";
import { ReplayArena } from "./replay-arena.tsx";
import { Playback } from "./playback.ts";
import { sessionRecords } from "./records.ts";
import { usePlaybackFrames } from "./use-playback.ts";

export function Preview(props: {
  code: string;
  n: number;
  token: string | null;
  speed: number;
}) {
  const { code, n, token, speed } = props;
  const [playback, setPlayback] = useState<Playback | null>(null);
  useEffect(() => {
    let live = true;
    sessionRecords.record(code, n, token).then(
      (record) => {
        if (!live) return;
        const started = new Playback(record.log, speed);
        started.play();
        setPlayback(started);
      },
      // The still cover says why there is no replay.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [code, n, token, speed]);
  usePlaybackFrames(playback);
  if (playback === null) return null;
  return (
    <span class="session-preview" data-tick={playback.tick}>
      <ReplayArena
        arena={playback.replay.arena}
        params={playback.params}
        screen={playback.screen}
        glideMs={1000 / playback.params.tick.ticksPerSecond / speed}
      />
    </span>
  );
}
