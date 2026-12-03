// A playback driven by the page's animation frames: the component redraws
// whenever it moved.

import { useEffect, useState } from "preact/hooks";
import type { Playback } from "./playback.ts";

export function usePlaybackFrames(playback: Playback | null): () => void {
  const [, setCount] = useState(0);
  const redraw = () => setCount((n) => n + 1);
  useEffect(() => {
    if (playback === null) return;
    let frame = 0;
    const loop = (now: number) => {
      if (playback.frame(now)) redraw();
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playback]);
  return redraw;
}
