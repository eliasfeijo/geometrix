// The room's battle screen, and a training's (M2 combat mode spec U-4, D18,
// D21, T-1; plan section 7.4): the world's arena, signs, keyboard, kit panel
// and events on the room's frames, with the room's header, the countdown's
// controls card, the pause's banner and the result table before everyone is
// back in the room.

import { useEffect, useMemo, useState } from "preact/hooks";
import {
  ArenaView,
  idleSecondsLeft,
  idleWarning,
  sideColor,
} from "../battle/arena-view.tsx";
import { eventLines, EventsList } from "../battle/events-list.tsx";
import { KitPanel } from "../battle/kit-panel.tsx";
import { DNA_GLYPHS, sideLetter } from "../battle/labels.ts";
import { isFormField, useBattleKeys } from "../battle/use-battle-keys.ts";
import { useNow } from "../battle/use-now.ts";
import {
  backSeconds,
  bannerText,
  battleTitle,
  helpText,
  idleText,
  outcomeText,
  pauserName,
  resultTitle,
  ROOM_SIDES,
  trainingDnas,
  trainingTitle,
  whoText,
} from "./battle-texts.ts";
import { useRoom, useRoomView } from "./context.ts";
import { ControlsCard } from "./controls-card.tsx";
import { rttText } from "./format.ts";
import { playedSeat, type RoomResultSeen, type RoomScreen } from "./store.ts";

export function RoomBattleScreen({ screen }: { screen: RoomScreen }) {
  const { store, control } = useRoom();
  const room = useRoomView()!;
  const { view, info, me, admin } = room;
  const played = playedSeat(screen, me.id);
  const hold = store.hold.value;
  const key = `${screen.training}:${screen.battle}`;

  const { stepGlides, predictor, tickMs } = useBattleKeys({
    battle: key,
    screen,
    played,
    motion: () => store.motion.value,
    held: () => store.hold.value ?? undefined,
    rttMs: () => store.inputRttMs,
    send: (command) => control.input(command),
    pause: () => control.pause(),
  });

  const { current, params, arena } = screen;
  const tps = params.tick.ticksPerSecond;
  const running = current.ended === null;
  const counting = running && current.countdownTicks > 0;
  const you = current.participants.find((p) => p.id === played);
  const results = screen.training ? store.trainingResult : store.result;
  const seen = results.value;
  const result = !running && seen?.battle === screen.battle ? seen : null;
  const card = useCard(key, counting);

  const lines = useMemo(
    () => eventLines(screen.events, tps, ROOM_SIDES, played),
    [screen.events, played],
  );
  const arenaLabel =
    info.arenas.find((a) => a.name === screen.arenaName)?.label ??
    screen.arenaName;
  const dnas = screen.training
    ? trainingDnas(screen, result?.summary ?? null)
    : null;

  return (
    <div class="room-battle">
      <div class="battle-screen" role="region" aria-label="Batalha">
        <div class="battle-main">
          <div class="battle-bar">
            <strong class="battle-title">
              {screen.training
                ? trainingTitle(dnas)
                : battleTitle(screen, arenaLabel)}
            </strong>
            {!screen.training && (
              <>
                <span class="battle-clock">
                  {(current.tick / tps).toFixed(1)} s
                </span>
                <span class="muted">sua latência {rttText(me)}</span>
              </>
            )}
            <span class="battle-bar-end room-buttons">
              {screen.training ? (
                <TrainingButtons dnas={dnas} />
              ) : (
                admin &&
                running && (
                  <Button
                    onClick={() => {
                      if (window.confirm("A batalha não conta. Parar?")) {
                        void control.send({ type: "stop" });
                      }
                    }}
                  >
                    Parar batalha
                  </Button>
                )
              )}
            </span>
          </div>
          <p class="battle-hint battle-who">
            {running ? helpText(you ?? null) : "A batalha acabou."}
          </p>
          <p class="battle-hint battle-idle-meter">
            {running &&
              !counting &&
              !idleWarning(current, params) &&
              idleText(
                Math.floor(current.idleTicks / tps),
                idleSecondsLeft(current, params),
              )}
          </p>
          {running && hold !== null && (
            <HoldBanner
              who={pauserName(view, hold)}
              canResume={you !== undefined}
            />
          )}
          {result !== null ? (
            <Result result={result} training={screen.training} dnas={dnas} />
          ) : (
            <div class="battle-stage room-stage">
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
                sides={ROOM_SIDES}
              />
              {card && (
                <div class="panel room-stage-card">
                  <ControlsCard
                    params={params}
                    pauseCountdownMs={info.pauseCountdownMs}
                  />
                </div>
              )}
            </div>
          )}
        </div>
        <aside class="battle-side">
          <InArena screen={screen} played={played} />
          {you !== undefined && <KitPanel p={you} params={params} />}
          <EventsList lines={lines} />
        </aside>
      </div>
    </div>
  );
}

/**
 * Whether the controls card is over the arena: during the countdown, then as
 * H says (note 8).
 */
function useCard(battle: string, counting: boolean): boolean {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const shown = chosen ?? counting;
  // The countdown's end, and another battle, forget what H chose.
  useEffect(() => setChosen(null), [battle, counting]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyH" || e.repeat || isFormField(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      setChosen(!shown);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown]);
  return shown;
}

/** A button that leaves the keyboard to the battle: Space stays the attack. */
function Button(props: { onClick(): void; children: string }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

function TrainingButtons({ dnas }: { dnas: ReturnType<typeof trainingDnas> }) {
  const { control } = useRoom();
  return (
    <>
      {dnas !== null && (
        <Button onClick={() => void control.send({ type: "train", ...dnas })}>
          Reiniciar
        </Button>
      )}
      <Button onClick={() => void control.send({ type: "stopTraining" })}>
        Sair do treino
      </Button>
    </>
  );
}

function HoldBanner(props: { who: string; canResume: boolean }) {
  const { store } = useRoom();
  const { info } = useRoomView()!;
  const hold = store.hold.value!;
  const now = useNow(hold.endsAt !== null);
  return (
    <p class="battle-hold" role="status">
      {bannerText(hold, props.who, now, info.pauseCountdownMs, props.canResume)}
    </p>
  );
}

/** Each side's participants in the arena (note 5). */
function InArena({
  screen,
  played,
}: {
  screen: RoomScreen;
  played: number | null;
}) {
  const { view, me } = useRoomView()!;
  const sides = [...new Set(screen.seats.map((s) => s.side))];
  return (
    <section class="battle-panel">
      <h2>Na arena</h2>
      {sides.map((side) => (
        <div key={side}>
          <h3 style={{ color: sideColor(side) }}>Lado {sideLetter(side)}</h3>
          <ul class="battle-roster">
            {screen.seats
              .filter((s) => s.side === side)
              .map((seat) => {
                const p = screen.current.participants.find(
                  (q) => q.id === seat.participant,
                );
                if (p === undefined) return null;
                return (
                  <li
                    key={p.id}
                    class={p.id === played ? "battle-played" : undefined}
                  >
                    <span style={{ color: sideColor(side) }}>
                      {DNA_GLYPHS[p.dna]} {p.name}
                    </span>
                    <span class="battle-hint">
                      {whoText(seat, view, me.id, screen.training)}
                    </span>
                    <span class="battle-num">
                      {p.hp}/{p.maxHp}
                    </span>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** The result table, in place of the arena (notes 10 and 11). */
function Result({
  result,
  training,
  dnas,
}: {
  result: RoomResultSeen;
  training: boolean;
  dnas: ReturnType<typeof trainingDnas>;
}) {
  const { control } = useRoom();
  const { info } = useRoomView()!;
  const now = useNow(!training);
  const { summary } = result;
  return (
    <section class="battle-panel battle-result">
      <h2>{resultTitle(summary)}</h2>
      <div class="battle-table-wrap">
        <table>
          <thead>
            <tr>
              <th>participante</th>
              <th>jogador</th>
              <th>desfecho</th>
              <th>HP</th>
              <th>dano dado</th>
              <th>recebido</th>
              <th>kills</th>
            </tr>
          </thead>
          <tbody>
            {summary.participants.map((p) => (
              <tr key={p.participant}>
                <td style={{ color: sideColor(p.side) }}>
                  {DNA_GLYPHS[p.dna]} {p.name} ({sideLetter(p.side)})
                </td>
                <td>{p.player === null ? "IA" : p.name}</td>
                <td>{outcomeText(p.outcome)}</td>
                <td class="battle-num">
                  {p.hp}/{p.maxHp}
                </td>
                <td class="battle-num">{p.dealt}</td>
                <td class="battle-num">{p.taken}</td>
                <td class="battle-num">{p.kills}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {training ? (
        <p class="room-buttons">
          {dnas !== null && (
            <Button
              onClick={() => void control.send({ type: "train", ...dnas })}
            >
              De novo
            </Button>
          )}
          <Button onClick={() => void control.send({ type: "stopTraining" })}>
            Voltar à sala
          </Button>
        </p>
      ) : (
        <p class="battle-hint">
          De volta à sala em {backSeconds(result.at, now, info.resultMs)} s
        </p>
      )}
    </section>
  );
}
