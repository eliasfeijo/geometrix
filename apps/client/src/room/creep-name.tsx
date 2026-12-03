// A creep named in its side's color, as the replay's moments and the cards
// name it: a human's shape lit from behind, a bot said to be one (D55).

import { sideColor } from "../battle/arena-view.tsx";
import type { MomentPart } from "./session/moments.ts";

/** A DNA's shape, lit when a human plays it. */
export function Glyph({ glyph, human }: { glyph: string; human: boolean }) {
  return <span class={human ? "human-shape" : undefined}>{glyph}</span>;
}

export const BotTag = () => <small class="bot-tag">bot</small>;

export function Parts({ parts }: { parts: readonly MomentPart[] }) {
  return (
    <>
      {parts.map((part, k) => (
        <span
          key={k}
          style={
            part.side === null ? undefined : { color: sideColor(part.side) }
          }
        >
          {part.creep === undefined ? (
            part.text
          ) : (
            <>
              {part.creep.name}{" "}
              <Glyph glyph={part.creep.glyph} human={part.creep.human} />
              {!part.creep.human && <BotTag />}
            </>
          )}
        </span>
      ))}
    </>
  );
}
