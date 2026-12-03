// The world client's battle screen (junction spec D11, D12, N-1, N-2; plan
// section 8): in place of the map while a battle is shown, the lab's arena,
// signs and keyboard on the frames the server sends, with the 3 s countdown,
// the idle clock and the end table. Who plays a participant (the creep this
// player dominates) moves it from the keyboard; anyone else watches. Back to
// the map (the button or Esc) stops the frames; the dominated creep then plays
// by its gambits, and the map's battle sign brings the screen back.

import type { BattleParams, ViewParticipant } from "@geometrix/battle";
import { isOwnCreep, type CreepView, type TeamView } from "@geometrix/sim";
import { useMemo } from "preact/hooks";
import {
  canDropInBattle,
  creepOfParticipant,
  holdText,
  playedParticipant,
  realTime,
  worldSides,
  type BattleScreen as Screen,
} from "./battle-session.ts";
import {
  ArenaView,
  idleSecondsLeft,
  idleWarning,
} from "./battle/arena-view.tsx";
import { eventLines, EventsList } from "./battle/events-list.tsx";
import { KitPanel } from "./battle/kit-panel.tsx";
import { DNA_GLYPHS } from "./battle/labels.ts";
import { ResultTable } from "./battle/result-table.tsx";
import { useBattleKeys } from "./battle/use-battle-keys.ts";
import { useNow } from "./battle/use-now.ts";
import { ChroniclePanel } from "./chronicle/chronicle-panel.tsx";
import { useGame } from "./context.ts";
import { teamName } from "./format.ts";
import { teamColor } from "./map/colors.ts";
import type { Hold } from "./store.ts";

export function BattleScreen() {
  const { store, viewer, send, battles } = useGame();
  const screen = store.battleScreen.value;
  const shown = store.shownBattle.value;
  const mine = store.myCreep.value;
  const played =
    screen === null ? null : playedParticipant(screen, mine?.id ?? null);

  const { stepGlides, predictor, tickMs } = useBattleKeys({
    battle: shown,
    screen,
    played,
    motion: () => store.motion.value,
    held: () =>
      screen === null ? undefined : store.holds.value.get(screen.battleId),
    rttMs: () => battles?.rttMs ?? 0,
    send: (command) => battles?.input(command),
    pause: () => battles?.pause(),
    escape: () => battles?.close(),
  });

  const sides = useMemo(
    () => (screen === null ? null : worldSides(screen.roster)),
    [screen?.roster],
  );
  const lines = useMemo(
    () =>
      screen === null || sides === null
        ? []
        : eventLines(
            screen.events,
            screen.params.tick.ticksPerSecond,
            sides,
            played,
          ),
    [screen?.events, sides, played],
  );

  const back = (
    <button type="button" onClick={() => battles?.close()} title="Esc">
      Voltar ao mapa
    </button>
  );

  if (screen === null || sides === null) {
    return (
      <div class="battle-screen" role="region" aria-label="Batalha">
        <div class="battle-main">
          <div class="battle-bar">
            <strong class="battle-title">Batalha</strong>
            <span class="muted">abrindo…</span>
            <span class="battle-bar-end">{back}</span>
          </div>
        </div>
      </div>
    );
  }

  const { current, params, arena, roster } = screen;
  const tps = params.tick.ticksPerSecond;
  const state = store.current.value?.state;
  const running = current.ended === null;
  const you = current.participants.find((p) => p.id === played);
  const hold = running ? store.holds.value.get(screen.battleId) : undefined;

  return (
    <div
      class={running ? "battle-screen" : "battle-screen is-ended"}
      role="region"
      aria-label="Batalha"
    >
      <div class="battle-main">
        <div class="battle-bar">
          <strong class="battle-title">Batalha</strong>
          <span class="battle-sides">
            {roster.sides.map((side, i) => {
              const team = side.kind === "team" ? side.team : null;
              return (
                <span key={i} style={{ color: teamColor(team) }}>
                  {i > 0 && <span class="muted"> × </span>}
                  {teamName(team)}
                </span>
              );
            })}
          </span>
          <span class="battle-clock">{(current.tick / tps).toFixed(1)} s</span>
          <span
            class="muted"
            title="Em tempo real enquanto alguém joga um participante com a tela aberta; senão, no relógio do mundo (D13)"
          >
            {hold?.state === "paused" || hold?.state === "resuming"
              ? "pausada"
              : realTime(current)
                ? "tempo real"
                : "relógio do mundo"}
          </span>
          <span class="battle-bar-end">{back}</span>
        </div>
        <p class="battle-hint battle-who">
          {you !== undefined
            ? `Você joga com ${you.name}. Setas ou WASD andam · Shift + seta vira · espaço ataca (segurar: a habilidade do DNA) · toque duplo na direção esquiva · Q larga a bolsa · E cata · P pausa para todos · Esc volta ao mapa.${duelistHint(you, params)}`
            : running
              ? "Assistindo. Esc volta ao mapa."
              : "A batalha acabou. Esc volta ao mapa."}
        </p>
        <p class="battle-hint battle-idle-meter">
          {running &&
            current.countdownTicks === 0 &&
            !idleWarning(current, params) &&
            `sem dano há ${(current.idleTicks / tps).toFixed(0)} s · todos fogem em ${idleSecondsLeft(current, params)} s`}
        </p>
        {hold !== undefined && <HoldBanner hold={hold} />}
        <div class="battle-stage">
          <ArenaView
            arena={arena}
            params={params}
            previous={screen.previous}
            current={current}
            arrivedAt={screen.at}
            glideMs={tickMs}
            motion={store.motion.value}
            stepGlides={stepGlides}
            predictor={predictor}
            effects={screen.effects}
            dominated={played}
            selected={null}
            onSelect={() => {}}
            sides={sides}
          />
        </div>
        {screen.ended !== null && (
          <ResultTable
            ended={screen.ended}
            seconds={(screen.ended.tick + 1) / tps}
            hash={null}
            sides={sides}
          />
        )}
      </div>
      <aside class="battle-side">
        <section class="battle-panel">
          <h2>Na arena</h2>
          {current.participants.length === 0 ? (
            <p class="battle-hint">Ninguém.</p>
          ) : (
            <ul class="battle-roster">
              {current.participants.map((p) => (
                <RosterRow
                  key={p.id}
                  p={p}
                  screen={screen}
                  state={state}
                  played={played}
                  team={viewer.team}
                  canAct={store.canAct.value && running}
                  color={sides.color(p.side)}
                  tag={sides.tag(p.side)}
                  onDominate={(creepId) =>
                    void send({ type: "dominate", creepId })
                  }
                  onRelease={() => void send({ type: "release" })}
                  canDrop={canDropInBattle(p, running, hold !== undefined)}
                  onDrop={() => battles?.input({ type: "drop", id: p.id })}
                />
              ))}
            </ul>
          )}
        </section>
        {you !== undefined && <KitPanel p={you} params={params} />}
        <EventsList lines={lines} />
        <ChroniclePanel />
      </aside>
    </div>
  );
}

/** The countdown of a hold, ticking while it has one. */
function HoldBanner({ hold }: { hold: Hold }) {
  const now = useNow(hold.endsAt !== null);
  return (
    <p class="battle-hold" role="status">
      {holdText(hold, now)}
    </p>
  );
}

/**
 * A participant in the roster: its HP, who plays it, and for the team's own
 * creeps, dominating it (D12), or releasing it and dropping its load.
 */
function RosterRow(props: {
  p: ViewParticipant;
  screen: Screen;
  state: TeamView | undefined;
  played: number | null;
  team: number;
  canAct: boolean;
  color: string;
  tag: string;
  onDominate(creepId: number): void;
  onRelease(): void;
  canDrop: boolean;
  onDrop(): void;
}) {
  const { p, screen, state, played } = props;
  const creepId = creepOfParticipant(screen.roster, p.id);
  const creep = state?.creeps.find((c) => c.id === creepId);
  const own: CreepView | null =
    creep !== undefined && isOwnCreep(creep) && creep.team === props.team
      ? creep
      : null;
  const who =
    p.id === played ? "você" : p.controller === "human" ? "jogador" : "IA";
  return (
    <li class={p.id === played ? "battle-played" : undefined}>
      <span class="battle-who-cell">
        <span style={{ color: props.color }}>
          {DNA_GLYPHS[p.dna]} {p.name} ({props.tag})
        </span>
        <span class="battle-hint">{who}</span>
      </span>
      <span class="battle-num">
        {p.hp}/{p.maxHp}
      </span>
      {own !== null &&
        (p.id === played ? (
          <span class="battle-actions">
            <button
              type="button"
              disabled={!props.canDrop}
              title="A carga vira despojo (tecla Q)"
              // No focus: Space stays the attack, not this button.
              onMouseDown={(e) => e.preventDefault()}
              onClick={props.onDrop}
            >
              Largar carga
            </button>
            <button type="button" onClick={props.onRelease}>
              Liberar
            </button>
          </span>
        ) : (
          <button
            type="button"
            disabled={!props.canAct || own.dominatedBy !== null}
            title="Dominar este creep na batalha (D12)"
            onClick={() => props.onDominate(own.id)}
          >
            Dominar
          </button>
        ))}
    </li>
  );
}

/**
 * On the map, while the dominated creep is in a battle whose screen is
 * closed (D11): the creep plays by its gambits, and this brings it back.
 */
export function BattleReturn() {
  const { store, battles } = useGame();
  const mine = store.myCreep.value;
  if (battles === undefined || mine === null || mine.battle === null) {
    return null;
  }
  if (store.shownBattle.value !== null) return null;
  const battle = mine.battle;
  return (
    <div class="battle-return" role="status">
      <span>{mine.name} está numa batalha, jogando pelos gambits.</span>
      <button class="primary" onClick={() => battles.open(battle)}>
        Voltar à batalha
      </button>
    </div>
  );
}

/**
 * What the arcane duelist adds for the triangle, when the battle has it on
 * (arcane duelist spec B-11): a tap in the window before the impact parries.
 */
function duelistHint(you: ViewParticipant, params: BattleParams): string {
  if (you.dna !== "triangle" || params.kits.parry.enabled !== 1) return "";
  return " ▲: um toque no espaço quando o golpe vai chegar apara; apara perfeito é o mais perto do impacto.";
}
