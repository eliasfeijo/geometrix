// The result table of a room battle (M2 combat mode plan section 7.4, note 11,
// D49), as the battle screen and the replay player show it: who survived
// longest first, with when each fell, and over HP, damage and kills a card of
// who did what.

import type { BattleSummary, ParticipantSummary } from "@geometrix/protocol";
import type { ComponentChildren } from "preact";
import { sideColor } from "../battle/arena-view.tsx";
import { DNA_GLYPHS, sideLetter } from "../battle/labels.ts";
import { outcomeText } from "./battle-texts.ts";
import {
  blowsOn,
  dealtTo,
  fallTick,
  finalBlow,
  killsOf,
  ranked,
  takenFrom,
  type Share,
  type Tally,
} from "./breakdown.ts";
import { Parts } from "./creep-name.tsx";
import { HoverCard } from "./hover-card.tsx";
import { blowText, creepPart, shareText, timeText } from "./session/moments.ts";

/** The blows the HP's card lists, the latest ones. */
const LAST_BLOWS = 5;

type RowProps = {
  summary: BattleSummary;
  /** Null while unknown: the table then has no cards. */
  tally: Tally | null;
  ticksPerSecond: number;
};

export function ResultRows({ summary, tally, ticksPerSecond }: RowProps) {
  return (
    <div class="battle-table-wrap">
      <table>
        <thead>
          <tr>
            <th>participante</th>
            <th>jogador</th>
            <th>desfecho</th>
            <th>caiu em</th>
            <th>HP</th>
            <th>dano dado</th>
            <th>recebido</th>
            <th>kills</th>
          </tr>
        </thead>
        <tbody>
          {ranked(summary).map((p) => {
            const fell = fallTick(summary, p.participant);
            const cell = (value: string | number, card: Card) => (
              <td class="battle-num">
                {tally === null ? (
                  value
                ) : (
                  <HoverCard card={() => card(tally)}>
                    <span class="room-detail" tabIndex={0}>
                      {value}
                    </span>
                  </HoverCard>
                )}
              </td>
            );
            const about = { summary, p, ticksPerSecond };
            return (
              <tr key={p.participant}>
                <td style={{ color: sideColor(p.side) }}>
                  {DNA_GLYPHS[p.dna]}{" "}
                  <span class={p.player === null ? undefined : "human-name"}>
                    {p.name}
                  </span>{" "}
                  ({sideLetter(p.side)})
                </td>
                <td>{p.player === null ? "IA" : p.name}</td>
                <td>{outcomeText(p.outcome)}</td>
                <td class="battle-num">
                  {fell === null ? "—" : timeText(fell, ticksPerSecond)}
                </td>
                {cell(`${p.hp}/${p.maxHp}`, (t) => (
                  <HpCard {...about} tally={t} />
                ))}
                {cell(p.dealt, (t) => (
                  <SharesCard
                    {...about}
                    title="Dano dado em"
                    shares={dealtTo(t, p.participant)}
                  />
                ))}
                {cell(p.taken, (t) => (
                  <SharesCard
                    {...about}
                    title="Dano recebido de"
                    shares={takenFrom(t, p.participant)}
                  />
                ))}
                {cell(p.kills, (t) => (
                  <KillsCard {...about} tally={t} />
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type Card = (tally: Tally) => ComponentChildren;

type About = {
  summary: BattleSummary;
  p: ParticipantSummary;
  ticksPerSecond: number;
};

function Title({ summary, p, what }: About & { what: string }) {
  return (
    <h3>
      {what} · <Parts parts={[creepPart(summary, p.participant)]} />
    </h3>
  );
}

/** How it ended up, the blow that felled it and the last ones it took. */
function HpCard(props: About & { tally: Tally }) {
  const { summary, p, tally, ticksPerSecond } = props;
  const fell = fallTick(summary, p.participant);
  const final = finalBlow(tally, p.participant);
  const last = blowsOn(tally, p.participant).slice(-LAST_BLOWS);
  return (
    <>
      <Title {...props} what="HP" />
      {fell === null ? (
        <p>
          Terminou com {p.hp} de {p.maxHp}.
        </p>
      ) : (
        <p>
          Caiu em {timeText(fell, ticksPerSecond)}
          {final !== null && (
            <>
              {" · golpe final de "}
              <Parts parts={[creepPart(summary, final.by)]} />
            </>
          )}
        </p>
      )}
      {last.length === 0 ? (
        <p class="muted">Não levou golpe.</p>
      ) : (
        <>
          <p class="muted">Últimos golpes que levou:</p>
          <ul>
            {last.map((blow, i) => (
              <li key={i}>
                {timeText(blow.tick, ticksPerSecond)} ·{" "}
                <Parts parts={[creepPart(summary, blow.by)]} /> ·{" "}
                {blowText(blow)}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function SharesCard(props: About & { title: string; shares: Share[] }) {
  return (
    <>
      <Title {...props} what={props.title} />
      {props.shares.length === 0 ? (
        <p class="muted">Ninguém.</p>
      ) : (
        <ul>
          {props.shares.map((share) => (
            <li key={share.other}>
              <Parts parts={[creepPart(props.summary, share.other)]} /> ·{" "}
              {shareText(share)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function KillsCard(props: About & { tally: Tally }) {
  const kills = killsOf(props.tally, props.p.participant);
  return (
    <>
      <Title {...props} what="Kills" />
      {kills.length === 0 ? (
        <p class="muted">Nenhuma.</p>
      ) : (
        <ul>
          {kills.map((fall) => (
            <li key={fall.victim}>
              {timeText(fall.tick, props.ticksPerSecond)} ·{" "}
              <Parts parts={[creepPart(props.summary, fall.victim)]} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
