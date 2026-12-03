// The card over a timeline mark (D48): each of its moments, and for a fall the
// blow that did it and what the one who felled took from the fallen in all.

import type { BattleSummary } from "@geometrix/protocol";
import { dealtTo, finalBlow, type Tally } from "../breakdown.ts";
import { Parts } from "../creep-name.tsx";
import {
  blowText,
  creepPart,
  momentParts,
  shareText,
  timeText,
  type Mark,
} from "./moments.ts";

export function MarkCard(props: {
  mark: Mark;
  summary: BattleSummary;
  tally: Tally;
  ticksPerSecond: number;
}) {
  const { mark, summary, tally } = props;
  return (
    <>
      <h3>{timeText(mark.tick, props.ticksPerSecond)}</h3>
      {mark.moments.map((moment, i) => {
        const { kind, participant, target } = moment;
        const fall = kind === "kill" && target !== undefined;
        const final = fall ? finalBlow(tally, target) : null;
        const share =
          fall && participant !== null
            ? dealtTo(tally, participant).find((s) => s.other === target)
            : undefined;
        return (
          <div key={i} class="session-mark-moment">
            <p>
              <Parts parts={momentParts(summary, moment)} />
            </p>
            {final !== null && (
              <p class="muted">golpe final: {blowText(final)}</p>
            )}
            {share !== undefined && (
              <p class="muted">
                <Parts parts={[creepPart(summary, participant!)]} /> tirou na
                batalha: {shareText(share)}
              </p>
            )}
          </div>
        );
      })}
    </>
  );
}
