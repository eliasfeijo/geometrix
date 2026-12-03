// The session's three worthiest badges, on a podium above the cards (D56). A
// click opens the battle's replay.

import type { BadgeParams, RoomBattleListing } from "@geometrix/protocol";
import { badgeName } from "../format.ts";
import { HoverCard } from "../hover-card.tsx";
import { BadgeCard, Earner } from "./badge-line.tsx";
import { useCover } from "./cover.tsx";
import { timeText } from "./moments.ts";
import { topStandouts, type Standout } from "./texts.ts";

const PLACES = ["1º", "2º", "3º"];

type Props = {
  code: string;
  token: string | null;
  params: BadgeParams;
  ticksPerSecond: number | null;
  /** The viewer's player, when in the room. */
  you: number | null;
  onSession(battle: number): void;
};

export function Podium(
  props: Props & { battles: readonly RoomBattleListing[] },
) {
  const top = topStandouts(props.battles, props.params, PLACES.length);
  if (top.length === 0) return null;
  return (
    <section>
      <h2>Melhores momentos da sessão</h2>
      <ol class="session-podium">
        {top.map((standout, i) => (
          <Step key={i} {...props} standout={standout} place={i} />
        ))}
      </ol>
    </section>
  );
}

function Step(props: Props & { standout: Standout; place: number }) {
  const { standout, place, params, you } = props;
  const { battle, badge, score } = standout;
  const { summary } = battle;
  // The battle's rate comes with its record, which its card reads anyway.
  const cover = useCover(props.code, battle.n, props.token);
  const tps = cover.cover?.params.tick.ticksPerSecond ?? props.ticksPerSecond;
  const yours =
    you !== null &&
    badge.kind !== "flawless" &&
    summary.participants.some(
      (p) => p.participant === badge.participant && p.player === you,
    );
  return (
    <li class={`session-step session-step-${place + 1}`}>
      <HoverCard
        class="session-step-slot"
        card={() => (
          <BadgeCard
            badge={badge}
            summary={summary}
            params={params}
            ticksPerSecond={tps}
          />
        )}
      >
        <button
          class={
            yours ? "session-step-card session-yours" : "session-step-card"
          }
          onClick={() => props.onSession(battle.n)}
        >
          <span class="session-place">{PLACES[place]}</span>
          <span class="session-step-what">
            <strong class="session-step-who">
              <Earner badge={badge} summary={summary} />
              {yours && <small class="session-you">você</small>}
            </strong>
            <span>{badgeName(badge)}</span>
            <small class="muted">
              batalha #{battle.n}
              {tps !== null && ` · ${timeText(badge.tick, tps)}`}
            </small>
          </span>
          <b class="session-score">{score}</b>
        </button>
      </HoverCard>
    </li>
  );
}
