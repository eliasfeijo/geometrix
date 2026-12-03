// The arena with no HUD and no one at the keyboard, as the session's covers
// and previews draw it (plan section 7.6).

import type { Arena, BattleParams } from "@geometrix/battle";
import { useMemo } from "preact/hooks";
import { ArenaView } from "../../battle/arena-view.tsx";
import { Predictor, StepGlides } from "../../battle/motion.ts";
import type { PlaybackScreen } from "./playback.ts";
import { ROOM_SIDES } from "../battle-texts.ts";

export function BareArena(props: {
  arena: Arena;
  params: BattleParams;
  screen: PlaybackScreen;
  /** One tick on the page's clock, ms. */
  glideMs: number;
}) {
  const { arena, params, screen } = props;
  const stepGlides = useMemo(() => new StepGlides(), []);
  const predictor = useMemo(() => new Predictor(), []);
  return (
    <ArenaView
      arena={arena}
      params={params}
      previous={screen.previous}
      current={screen.current}
      arrivedAt={screen.at}
      glideMs={props.glideMs}
      motion="tick"
      stepGlides={stepGlides}
      predictor={predictor}
      effects={screen.effects}
      dominated={null}
      selected={null}
      onSelect={() => {}}
      sides={ROOM_SIDES}
      bare
    />
  );
}
