// The session screen (M2 combat mode spec S-1, S-5, D32, D34; plan section
// 7.6): the session's battles as cards, those with a badge first, the rarest
// badge first, then the others, newest first; the admin's download (K-3).

import { BotTag, Glyph } from "../creep-name.tsx";
import type {
  RoomBattleListing,
  RoomBattlesResponse,
} from "@geometrix/protocol";
import { useRef, useState } from "preact/hooks";
import { ApiError } from "../../api.ts";
import { sideColor } from "../../battle/arena-view.tsx";
import { BadgeLine } from "./badge-line.tsx";
import { Podium } from "./podium.tsx";
import { roomHttpText } from "../texts.ts";
import { sessionFile } from "./api.ts";
import { Cover, useCover } from "./cover.tsx";
import { useFeed, useNear, useOnScreen } from "./feed.ts";
import type { SessionPagesProps } from "./live.ts";
import { Preview } from "./preview.tsx";
import { RunningNotice } from "./session-pages.tsx";
import {
  cardGroups,
  cardLine,
  cardSides,
  rankedBadges,
  sessionTitle,
} from "./texts.ts";
import { useSessionData } from "./use-session.ts";

export function SessionScreen(props: SessionPagesProps) {
  const { code, live } = props;
  const { data, error } = useSessionData(code, live?.battles ?? null);
  const closed = data !== null && data.room.closedAt !== null;
  return (
    <>
      <header class="top-bar">
        {!closed && (
          <button class="ghost" onClick={props.onRoom}>
            ← Sala
          </button>
        )}
        <strong>
          {data === null
            ? "Sessão"
            : sessionTitle(
                code,
                data.battles.length,
                data.room.players.length,
                data.room.title,
              )}
        </strong>
        <span class="spacer" />
        <Download {...props} closed={closed} />
      </header>
      <RunningNotice {...props} />
      <main class="session-body">
        {error !== null && <p class="error">{error}</p>}
        {data === null ? (
          error === null && <p class="muted">Carregando a sessão…</p>
        ) : (
          <Cards {...props} data={data} />
        )}
      </main>
    </>
  );
}

/**
 * "Baixar sessão", the admin's (K-3). A closed room says who nobody is, so
 * whoever kept a token there may try, and the server refuses all but the
 * admin's.
 */
function Download(props: SessionPagesProps & { closed: boolean }) {
  const { code, token, live, closed } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const may = live === null ? closed : live.admin;
  if (token === null || !may) return null;
  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      const file = await sessionFile(code, token);
      save(`sala-${code}-sessao.json`, JSON.stringify(file));
    } catch (e) {
      setError(roomHttpText(e instanceof ApiError ? e.code : "http"));
    }
    setBusy(false);
  };
  return (
    <>
      {error !== null && <span class="error">{error}</span>}
      <button disabled={busy} onClick={() => void download()}>
        Baixar sessão
      </button>
    </>
  );
}

function save(name: string, text: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

type CardsProps = SessionPagesProps & { data: RoomBattlesResponse };

function Cards(props: CardsProps) {
  const { data } = props;
  if (data.battles.length === 0) {
    return <p class="muted">Nenhuma batalha ainda.</p>;
  }
  const params = data.session.badges;
  const feed = useFeed();
  const { standouts, others } = cardGroups(data.battles, params);
  const group = (title: string, battles: RoomBattleListing[]) =>
    battles.length > 0 && (
      <section>
        <h2>{title}</h2>
        <ul class="session-cards">
          {battles.map((battle) => (
            <Card key={battle.n} {...props} battle={battle} />
          ))}
        </ul>
      </section>
    );
  return (
    <>
      <Podium
        players={data.room.players}
        battles={data.battles}
        params={params}
        you={props.live?.you ?? null}
        onSession={props.onSession}
      />
      {group("Com destaque (a maior pontuação primeiro)", standouts)}
      {group("As outras (a mais nova primeiro)", others)}
      <p class="muted">
        {feed
          ? "O card na tela roda o replay acelerado (×"
          : "Mouse sobre um card: o replay roda acelerado (×"}
        {data.session.previewSpeed}){" "}
        {feed
          ? "dentro da capa · toque: o player"
          : "dentro da capa · clique: o player"}
      </p>
    </>
  );
}

function Card(props: CardsProps & { battle: RoomBattleListing }) {
  const { battle, live, code, token, data } = props;
  const { summary } = battle;
  const item = useRef<HTMLLIElement>(null);
  const cover = useCover(code, battle.n, token, useNear(item));
  const [over, setOver] = useState(false);
  // P's D28: on a phone the card on screen plays, with no hover.
  const feed = useFeed();
  const onScreen = useOnScreen(item, feed);
  const playing = feed ? onScreen : over;
  const tps =
    cover.cover?.params.tick.ticksPerSecond ?? live?.ticksPerSecond ?? null;
  return (
    <li ref={item}>
      <button
        class="session-card"
        onClick={() => props.onSession(battle.n)}
        onMouseEnter={() => setOver(true)}
        onMouseLeave={() => setOver(false)}
      >
        <Cover {...cover}>
          {playing && (
            <Preview
              code={code}
              n={battle.n}
              token={token}
              speed={props.data.session.previewSpeed}
            />
          )}
        </Cover>
        <strong>{cardLine(battle, tps)}</strong>
        <span class="session-sides">
          {cardSides(summary).map((s) => (
            <span key={s.side} class="session-lineup">
              <b style={{ color: sideColor(s.side) }}>Lado {s.letter}</b>
              {s.names.map((n, i) => (
                <span
                  key={i}
                  class="session-name"
                  style={{ borderColor: sideColor(s.side) }}
                >
                  <span style={{ color: sideColor(s.side) }}>
                    <Glyph glyph={n.glyph} human={n.human} />
                  </span>{" "}
                  {n.name}
                  {!n.human && <BotTag />}
                </span>
              ))}
            </span>
          ))}
        </span>
        <span class="session-badges">
          {rankedBadges(summary, data.session.badges).map((badge, i) => (
            <BadgeLine
              key={i}
              badge={badge}
              summary={summary}
              params={data.session.badges}
              ticksPerSecond={tps}
            />
          ))}
        </span>
      </button>
    </li>
  );
}
