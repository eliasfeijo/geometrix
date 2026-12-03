// "Na sala", the score and the last battle (M2 combat mode plan section 7.2,
// notes 5, 8 and 9).

import { useRoom, useRoomView } from "./context.ts";
import {
  badgeText,
  lastBattleText,
  modeText,
  playerName,
  rttBand,
  rttText,
  scoreTitle,
  sortedScore,
} from "./format.ts";

export function PlayerList() {
  const { control } = useRoom();
  const room = useRoomView();
  if (room === null) return null;
  const { view, me, admin } = room;
  const pass = (to: number, name: string) => {
    if (window.confirm(`Passar o admin para ${name}?`)) {
      void control.send({ type: "passAdmin", to });
    }
  };
  return (
    <section class="panel">
      <h2>Na sala · {view.players.length}</h2>
      <ul class={admin ? "room-players room-players-admin" : "room-players"}>
        {view.players.map((p) => (
          <li key={p.id} class={p.connected ? undefined : "muted"}>
            <span class="room-star">{p.id === view.admin ? "★" : ""}</span>
            <span class="room-player">
              {p.name}
              {p.id === me.id && " (você)"}
            </span>
            <span class="muted">
              {p.id === view.admin && "admin · "}
              {modeText(view, p)}
            </span>
            <span class={`room-rtt rtt-${rttBand(p)}`}>{rttText(p)}</span>
            {admin &&
              (p.connected && p.id !== me.id ? (
                <button onClick={() => pass(p.id, p.name)}>tornar admin</button>
              ) : (
                <span />
              ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ScoreTable() {
  const room = useRoomView();
  if (room === null) return null;
  const { view, me } = room;
  return (
    <section class="panel">
      <h2>{scoreTitle(view.battles)}</h2>
      {view.score.length === 0 ? (
        <p class="muted">Ninguém pontuou ainda.</p>
      ) : (
        <table class="room-score">
          <thead>
            <tr>
              <th>jogador</th>
              <th>batalhas</th>
              <th>vitórias</th>
              <th>kills</th>
              <th>mortes</th>
            </tr>
          </thead>
          <tbody>
            {sortedScore(view.score).map((row) => (
              <tr
                key={row.player}
                class={row.player === me.id ? "room-own" : undefined}
              >
                <td>{playerName(view, row.player)}</td>
                <td class="battle-num">{row.battles}</td>
                <td class="battle-num">{row.wins}</td>
                <td class="battle-num">{row.kills}</td>
                <td class="battle-num">{row.deaths}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Hidden before the first battle. */
export function LastBattle() {
  const { store } = useRoom();
  const room = useRoomView();
  const result = store.result.value;
  if (room === null || result === null) return null;
  const tps = room.view.params.tick.ticksPerSecond;
  return (
    <section class="panel room-last">
      <strong>Última batalha</strong>{" "}
      {lastBattleText(result.battle, result.summary, tps)}
      {result.summary.badges.length > 0 && (
        <p class="muted">
          {result.summary.badges
            .map((b) => badgeText(b, result.summary))
            .join(" · ")}
        </p>
      )}
    </section>
  );
}
