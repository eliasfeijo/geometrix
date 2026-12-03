// The session's three players or bots with the most badge points, on a podium
// above the cards (D56). A click opens the replay of their worthiest badge.

import type {
  BadgeParams,
  RoomBattleListing,
  RoomSessionRoom,
} from "@geometrix/protocol";
import { BotTag } from "../creep-name.tsx";
import { badgeName } from "../format.ts";
import { HoverCard } from "../hover-card.tsx";
import { Earner } from "./badge-line.tsx";
import { ranking, type Ranked } from "./texts.ts";

const PLACES = ["1º", "2º", "3º"];

type Props = {
  players: RoomSessionRoom["players"];
  params: BadgeParams;
  /** The viewer's player, when in the room. */
  you: number | null;
  onSession(battle: number): void;
};

export function Podium(
  props: Props & { battles: readonly RoomBattleListing[] },
) {
  const top = ranking(props.battles, props.params).slice(0, PLACES.length);
  if (top.length === 0) return null;
  return (
    <section>
      <h2>Ranking de destaques da sessão</h2>
      <ol class="session-podium">
        {top.map((ranked, i) => (
          <Step
            key={ranked.player ?? ranked.name}
            {...props}
            ranked={ranked}
            place={i}
          />
        ))}
      </ol>
    </section>
  );
}

const counted = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

function Step(props: Props & { ranked: Ranked; place: number }) {
  const { ranked, place, you } = props;
  const { player, total, earned } = ranked;
  const best = earned[0]!;
  const name = props.players.find((p) => p.id === player)?.name ?? ranked.name;
  const bot = player === null;
  const yours = !bot && player === you;
  const battles = new Set(earned.map((s) => s.battle.n)).size;
  return (
    <li class={`session-step session-step-${place + 1}`}>
      <HoverCard
        class="session-step-slot"
        card={() => <Earned name={name} ranked={ranked} />}
      >
        <button
          class={
            yours ? "session-step-card session-yours" : "session-step-card"
          }
          onClick={() => props.onSession(best.battle.n)}
        >
          <span class="session-place">{PLACES[place]}</span>
          <span class="session-step-what">
            <strong class="session-step-who">
              {name}
              {bot && <BotTag />}
              {yours && <small class="session-you">você</small>}
            </strong>
            <span>
              {counted(earned.length, "destaque", "destaques")} em{" "}
              {counted(battles, "batalha", "batalhas")}
            </span>
            <small class="muted">
              melhor: {badgeName(best.badge)} (#{best.battle.n})
            </small>
          </span>
          <b class="session-score">{total}</b>
        </button>
      </HoverCard>
    </li>
  );
}

/** Past this many badges the card only counts the rest. */
const LISTED = 10;

function Earned({ name, ranked }: { name: string; ranked: Ranked }) {
  const rest = ranked.earned.length - LISTED;
  return (
    <>
      <h3>
        {name}
        {ranked.player === null && <BotTag />} · {ranked.total} pontos
      </h3>
      {ranked.earned.slice(0, LISTED).map((s, i) => (
        <p key={i} class="session-earned">
          <span class="muted">#{s.battle.n}</span>
          <span>{badgeName(s.badge)}</span>
          <Earner badge={s.badge} summary={s.battle.summary} />
          <b class="session-score">{s.score}</b>
        </p>
      ))}
      {rest > 0 && (
        <p class="muted">
          e mais {counted(rest, "destaque", "destaques")} de menos pontos
        </p>
      )}
    </>
  );
}
