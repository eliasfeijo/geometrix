// A creep named in its side's color, as the replay's moments and the cards
// name it.

import { sideColor } from "../battle/arena-view.tsx";
import type { MomentPart } from "./session/moments.ts";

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
          {part.text}
        </span>
      ))}
    </>
  );
}
