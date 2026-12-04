// The room's battle screen, and a training's (M2 combat mode spec U-4, D18,
// D21, T-1; plan section 7.4): the world's arena, signs, keyboard, kit panel
// and events on the room's frames, with the room's header, the controls card
// (on H, and while a training is paused, D42, D47), the pause's
// banner and, over the arena's last state, the verdict and then the result
// table before everyone is back in the room (D40).

import { Glyph } from "./creep-name.tsx";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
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
  ANNOUNCE_MS,
  backSeconds,
  bannerText,
  battleTitle,
  helpText,
  idleText,
  pauserName,
  resultTitle,
  ROOM_SIDES,
  standingNames,
  trainingDnas,
  trainingTitle,
  whoText,
} from "./battle-texts.ts";
import { useRoom, useRoomView } from "./context.ts";
import { CardOverlay } from "./controls-card.tsx";
import { placeOf, rttText } from "./format.ts";
import { PlayerList } from "./players.tsx";
import { ResultRows } from "./result-rows.tsx";
import { NextBattleBanner } from "./next-battle.tsx";
import { BOTS_BATTLE_TEXT, botsBattle } from "./open-room.ts";
import { useTally } from "./use-tally.ts";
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
  // D42, D47: a training's card is up while it is paused, and H pauses it; in
  // a room battle it comes up only on H.
  const card = useCard(key, {
    training: screen.training,
    running,
    paused: hold?.state === "paused",
    pause: () => control.pause(),
  });
  const dna =
    current.participants.find((p) => p.id === played)?.dna ??
    placeOf(view.form, me.id)?.at.dna ??
    null;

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
            {!running ? (
              "A batalha acabou."
            ) : view.open && !screen.training && botsBattle(screen.seats) ? (
              // P's D33: a bots' battle (D31) says how to get into the next.
              <strong>{BOTS_BATTLE_TEXT}</strong>
            ) : (
              helpText(you ?? null)
            )}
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
              humans={humansOf(screen.seats)}
              selected={null}
              onSelect={() => {}}
              sides={ROOM_SIDES}
              hideOutcome
            />
            {result !== null && (
              <Result result={result} screen={screen} dnas={dnas} />
            )}
          </div>
        </div>
        <aside class="battle-side">
          <InArena screen={screen} played={played} />
          {you !== undefined && <KitPanel p={you} params={params} />}
          <EventsList lines={lines} />
          {/* P's D22: the open room runs battle after battle, so its admin
              expels from here too. */}
          {view.open && view.admin === me.id && !screen.training && (
            <PlayerList />
          )}
        </aside>
      </div>
      {card.shown && (
        <CardOverlay
          params={params}
          pauseCountdownMs={info.pauseCountdownMs}
          dna={dna}
          dim={screen.training}
          modal={false}
          onClose={card.toggle}
        />
      )}
    </div>
  );
}

/**
 * Whether the controls card is up, and H's toggle (D42, D47): in a training,
 * while it is paused, H pausing and resuming it; in a room battle, as H says.
 */
function useCard(
  battle: string,
  at: {
    training: boolean;
    running: boolean;
    paused: boolean;
    pause(): void;
  },
): { shown: boolean; toggle(): void } {
  const [asked, setAsked] = useState(false);
  const shown = at.training ? at.running && at.paused : asked;
  const toggle = () => {
    if (!at.training) setAsked(!shown);
    else if (at.running) at.pause();
  };
  const live = useRef(toggle);
  live.current = toggle;
  // Another battle forgets what H chose.
  useEffect(() => setAsked(false), [battle]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyH" || e.repeat || isFormField(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      live.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return { shown, toggle };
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

/** The participants a player has (D55). */
const humansOf = (seats: RoomScreen["seats"]) =>
  new Set(seats.filter((s) => s.player !== null).map((s) => s.participant));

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
                      <Glyph
                        glyph={DNA_GLYPHS[p.dna]}
                        human={seat.player !== null}
                      />{" "}
                      {p.name}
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

/**
 * The result over the arena's last state (D40; plan 7.4, notes 10 and 11):
 * first the verdict alone in the middle, then it moves up and the table comes
 * over the dimmed arena.
 */
function Result({
  result,
  screen,
  dnas,
}: {
  result: RoomResultSeen;
  screen: RoomScreen;
  dnas: ReturnType<typeof trainingDnas>;
}) {
  const { control, store } = useRoom();
  const { info } = useRoomView()!;
  const { training } = screen;
  const tally = useTally(screen);
  const [announced, setAnnounced] = useState(false);
  useEffect(() => {
    setAnnounced(false);
    const left = result.at + ANNOUNCE_MS - performance.now();
    const timer = window.setTimeout(() => setAnnounced(true), left);
    return () => window.clearTimeout(timer);
  }, [result.at]);
  const now = useNow(announced && !training);
  const { summary } = result;
  const standing = standingNames(summary);
  const color =
    summary.winnerSide === null ? undefined : sideColor(summary.winnerSide);
  return (
    <div class={announced ? "room-end room-end-table" : "room-end"}>
      {/* P's D33: the open room's next start, at the top of the result. */}
      {!training && <NextBattleBanner />}
      <div class="room-verdict" role="status" style={{ borderColor: color }}>
        <h2 style={{ color }}>{resultTitle(summary)}</h2>
        {standing !== null && <p>{standing}</p>}
      </div>
      {announced && (
        <section class="battle-panel battle-result">
          <ResultRows
            summary={summary}
            tally={tally}
            ticksPerSecond={screen.params.tick.ticksPerSecond}
          />
          {training ? (
            <p class="room-buttons">
              {dnas !== null && (
                <Button
                  onClick={() => void control.send({ type: "train", ...dnas })}
                >
                  De novo
                </Button>
              )}
              <Button
                onClick={() => void control.send({ type: "stopTraining" })}
              >
                Voltar à sala
              </Button>
            </p>
          ) : (
            <p class="room-buttons">
              <Button onClick={() => store.leaveResult()}>Voltar à sala</Button>
              <span class="battle-hint">
                De volta à sala em{" "}
                {backSeconds(
                  result.at,
                  now,
                  // P's D29: the server's time left, else the whole time.
                  result.remainingMs ?? info.resultMs,
                )}{" "}
                s
              </span>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
