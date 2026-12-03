// A badge as the session's screens show it (D56): what it is, who earned it in
// their side's color, and its score; under the pointer, what earns it and, of
// the kills it counts, who fell and when.

import type { Badge, BadgeParams, BattleSummary } from "@geometrix/protocol";
import { sideColor } from "../../battle/arena-view.tsx";
import { DNA_GLYPHS, sideLetter } from "../../battle/labels.ts";
import { BotTag, Glyph } from "../creep-name.tsx";
import { badgeName } from "../format.ts";
import { HoverCard } from "../hover-card.tsx";
import { timeText } from "./moments.ts";
import { badgeRule, badgeScore, felledBy } from "./texts.ts";

type Props = {
  badge: Badge;
  summary: BattleSummary;
  params: BadgeParams;
  /** Null until the battle's rate is known: the falls then show no time. */
  ticksPerSecond: number | null;
};

const earner = ({ badge, summary }: Pick<Props, "badge" | "summary">) =>
  badge.kind === "flawless"
    ? undefined
    : summary.participants.find((p) => p.participant === badge.participant);

/** "● elias", or a whole side, in its color. */
export function Earner(props: Pick<Props, "badge" | "summary">) {
  const { badge } = props;
  if (badge.kind === "flawless") {
    return (
      <span style={{ color: sideColor(badge.side) }}>
        Lado {sideLetter(badge.side)}
      </span>
    );
  }
  const who = earner(props);
  if (who === undefined) return null;
  return (
    <span style={{ color: sideColor(who.side) }}>
      <Glyph glyph={DNA_GLYPHS[who.dna]} human={who.player !== null} />{" "}
      {who.name}
      {who.player === null && <BotTag />}
    </span>
  );
}

export function BadgeLine(props: Props) {
  const { badge, summary, params } = props;
  return (
    <HoverCard class="session-badge-slot" card={() => <BadgeCard {...props} />}>
      <span class="session-badge">
        <span class="session-badge-name">{badgeName(badge)}</span>
        <span class="session-badge-who">
          <Earner badge={badge} summary={summary} />
        </span>
        <b class="session-score">{badgeScore(badge, params)}</b>
      </span>
    </HoverCard>
  );
}

export function BadgeCard(props: Props) {
  const { badge, summary, params, ticksPerSecond } = props;
  const who = earner(props);
  const counted = badge.kind === "multiKill" || badge.kind === "oneAgainstMany";
  const falls =
    counted && who !== undefined
      ? felledBy(summary, who.participant, badge.kind === "oneAgainstMany")
      : [];
  return (
    <>
      <h3>
        {badgeName(badge)} · {badgeScore(badge, params)} pontos
      </h3>
      <p>{badgeRule(badge, params)}</p>
      {badge.kind === "loneWinner" && who !== undefined && (
        <p class="muted">
          Terminou com {who.hp}/{who.maxHp} de HP.
        </p>
      )}
      {falls.map((fall) => (
        <p key={fall.victim.participant}>
          {ticksPerSecond !== null && (
            <span class="muted">{timeText(fall.tick, ticksPerSecond)} </span>
          )}
          derruba{" "}
          <span style={{ color: sideColor(fall.victim.side) }}>
            <Glyph
              glyph={DNA_GLYPHS[fall.victim.dna]}
              human={fall.victim.player !== null}
            />{" "}
            {fall.victim.name}
            {fall.victim.player === null && <BotTag />}
          </span>
        </p>
      ))}
    </>
  );
}
