// The arena with nobody at its keyboard, as the session's screens draw it
// (plan sections 7.6 and 7.7): the covers and previews with no HUD, the
// player's "como na batalha ao vivo".

import type { Arena, BattleParams } from "@geometrix/battle";
import { useMemo } from "preact/hooks";
import { ArenaView } from "../../battle/arena-view.tsx";
import { Predictor, StepGlides } from "../../battle/motion.ts";
import type { PlaybackScreen } from "./playback.ts";
import { ROOM_SIDES } from "../battle-texts.ts";

export function ReplayArena(props: {
  arena: Arena;
  params: BattleParams;
  screen: PlaybackScreen;
  /** One tick on the page's clock, ms. */
  glideMs: number;
  /** The names, HP and clocks of the live battle; none on a cover. */
  hud?: boolean;
  /** The participants a player had (D55). */
  humans?: ReadonlySet<number>;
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
      humans={props.humans}
      selected={null}
      onSelect={() => {}}
      sides={ROOM_SIDES}
      bare={props.hud !== true}
      hideOutcome
    />
  );
}
