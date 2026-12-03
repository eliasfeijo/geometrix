// The replay player (M2 combat mode spec S-3, S-4, D33; plan section 7.7): a
// stored battle replayed in the browser from its commands, with play, pause,
// the speeds, the timeline marked with its best moments and the list that
// jumps to each, a lead-in before it; at the end the result table in the
// arena's place, and whether the replay reached the stored hash.

import type {
  BattleSummary,
  RoomBattleRecord,
  RoomBattlesResponse,
} from "@geometrix/protocol";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { sideColor } from "../../battle/arena-view.tsx";
import { DNA_GLYPHS, sideLetter } from "../../battle/labels.ts";
import { isFormField } from "../../battle/use-battle-keys.ts";
import { REACTION_LABELS } from "../../lab/labels.ts";
import { ANNOUNCE_MS, resultTitle } from "../battle-texts.ts";
import { Glyph, Parts } from "../creep-name.tsx";
import { HoverCard } from "../hover-card.tsx";
import { ResultRows } from "../result-rows.tsx";
import { MarkCard } from "./mark-card.tsx";
import { replayTally } from "./replay.ts";
import { ReplayArena } from "./replay-arena.tsx";
import type { SessionPagesProps } from "./live.ts";
import {
  currentMoments,
  jumpTick,
  MOMENT_LEGEND,
  momentParts,
  replayTitle,
  timelineMarks,
  timeText,
} from "./moments.ts";
import { Playback } from "./playback.ts";
import { sessionRecords } from "./records.ts";
import { RunningNotice } from "./session-pages.tsx";
import { coverError } from "./texts.ts";
import { usePlaybackFrames } from "./use-playback.ts";
import { useSessionData } from "./use-session.ts";

export const SPEEDS = [1, 2, 4, 8] as const;

/** A row of the timeline's marks, px. */
const ROW_PX = 18;

/** Past this many participants the replay's lists are drawn tight. */
const CROWD = 10;

/** A mark this close to an end grows inwards, so as not to widen the page. */
const MARK_EDGE_PERMILLE = 30;

function markSlot(at: number, ticks: number): string {
  const permille = (1000 * at) / ticks;
  if (permille < MARK_EDGE_PERMILLE) return "session-mark-slot session-first";
  if (permille > 1000 - MARK_EDGE_PERMILLE) {
    return "session-mark-slot session-last";
  }
  return "session-mark-slot";
}

type Loaded = { record: RoomBattleRecord; playback: Playback };

export function PlayerScreen(props: SessionPagesProps & { n: number }) {
  const { code, token, n } = props;
  const { data, error: listError } = useSessionData(code, n);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setLoaded(null);
    setError(null);
    sessionRecords.record(code, n, token).then(
      (record) => {
        if (!live) return;
        try {
          const playback = new Playback(record.log, SPEEDS[0]);
          playback.play();
          setLoaded({ record, playback });
        } catch (e) {
          setError(coverError(e));
        }
      },
      (e: unknown) => {
        if (live) setError(coverError(e));
      },
    );
    return () => {
      live = false;
    };
  }, [code, n, token]);
  const ready = loaded !== null && loaded.record.n === n && data !== null;
  return (
    <>
      {ready ? (
        <Player key={n} {...props} {...loaded} data={data} />
      ) : (
        <>
          <header class="top-bar">
            <BackToSession {...props} />
            <strong>Batalha #{n}</strong>
          </header>
          <RunningNotice {...props} />
          <main class="session-body">
            <p class={(error ?? listError) ? "error" : "muted"}>
              {error ?? listError ?? "Carregando o replay…"}
            </p>
          </main>
        </>
      )}
    </>
  );
}

function BackToSession(props: SessionPagesProps) {
  return (
    <button class="ghost" onClick={() => props.onSession(null)}>
      ← Sessão
    </button>
  );
}

type PlayerProps = SessionPagesProps &
  Loaded & { n: number; data: RoomBattlesResponse };

function Player(props: PlayerProps) {
  const { n, record, playback, data, live } = props;
  const { summary } = record;
  const tps = playback.params.tick.ticksPerSecond;
  const marks = timelineMarks(summary, playback.ticks);
  const tally = useMemo(() => replayTally(record.log), [record]);
  // D48: the moment asked for, kept apart from the ones the replay is on.
  const [picked, setPicked] = useState<number | null>(null);
  const rows = 1 + Math.max(0, ...marks.map((m) => m.row));
  const redraw = usePlaybackFrames(playback);
  const act = (change: () => void) => {
    change();
    redraw();
  };
  const toggle = () =>
    act(() => (playback.playing ? playback.pause() : playback.play()));
  const keys = useRef(toggle);
  keys.current = toggle;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || isOtherField(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) keys.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // At the end the arena stays a moment on its last state, then the table.
  const ended = playback.ended;
  const [table, setTable] = useState(false);
  const [matches, setMatches] = useState<boolean | null>(null);
  useEffect(() => {
    if (!ended) {
      setTable(false);
      return;
    }
    void playback.replay.matches().then(setMatches);
    const timer = window.setTimeout(() => setTable(true), ANNOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [ended]);

  const jump = (tick: number) => {
    setPicked(tick);
    act(() => {
      playback.seek(jumpTick({ tick }, data.session.momentLeadInMs, tps));
      playback.play();
    });
  };

  return (
    <>
      <header class="top-bar">
        <BackToSession {...props} />
        <strong>{replayTitle(n, summary, live?.arenas ?? [], tps)}</strong>
        <span class="spacer" />
        {matches !== null && (
          <span class={matches ? "session-match" : "error"} role="status">
            {matches ? "replay confere ✓" : "replay diverge"}
          </span>
        )}
      </header>
      <RunningNotice {...props} />
      <main class="session-player">
        <div class="session-player-main">
          <div class="session-stage">
            {table ? (
              <section
                class={
                  summary.participants.length > CROWD
                    ? "battle-panel battle-result session-result session-crowded"
                    : "battle-panel battle-result session-result"
                }
              >
                <h2>{resultTitle(summary)}</h2>
                <ResultRows
                  summary={summary}
                  tally={tally}
                  ticksPerSecond={tps}
                />
              </section>
            ) : (
              <Stage playback={playback} summary={summary} />
            )}
          </div>
          <div class="session-controls">
            <ControlButton
              label={playback.playing ? "Pausar" : "Tocar"}
              onClick={toggle}
            >
              {playback.playing ? "⏸" : "▶"}
            </ControlButton>
            {SPEEDS.map((speed) => (
              <ControlButton
                key={speed}
                active={playback.speed === speed}
                onClick={() => act(() => playback.setSpeed(speed))}
              >
                {`×${speed}`}
              </ControlButton>
            ))}
            <span class="session-time">
              {timeText(playback.tick, tps)} / {timeText(playback.ticks, tps)}
            </span>
          </div>
          <div class="session-timeline">
            <div class="session-marks" style={{ height: `${rows * ROW_PX}px` }}>
              {marks.map((mark) => (
                <HoverCard
                  key={mark.tick}
                  class={markSlot(mark.tick, playback.ticks)}
                  style={{
                    left: `${(100 * mark.tick) / playback.ticks}%`,
                    bottom: `${mark.row * ROW_PX}px`,
                  }}
                  card={() => (
                    <MarkCard
                      mark={mark}
                      summary={summary}
                      tally={tally}
                      ticksPerSecond={tps}
                    />
                  )}
                >
                  <button
                    class={
                      picked === mark.tick
                        ? "session-mark session-picked"
                        : "session-mark"
                    }
                    aria-label={`Momento em ${timeText(mark.tick, tps)}`}
                    style={{
                      borderColor:
                        mark.letters[0]!.side === null
                          ? undefined
                          : sideColor(mark.letters[0]!.side),
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => jump(mark.tick)}
                  >
                    <Parts
                      parts={mark.letters.map((l) => ({
                        text: l.letter,
                        side: l.side,
                      }))}
                    />
                  </button>
                </HoverCard>
              ))}
            </div>
            <input
              type="range"
              aria-label="Linha do tempo"
              min={0}
              max={playback.ticks}
              value={playback.tick}
              onInput={(e) => {
                const tick = Number(e.currentTarget.value);
                setPicked(null);
                act(() => playback.seek(tick));
              }}
            />
            <p class="muted">{MOMENT_LEGEND}</p>
          </div>
        </div>
        <aside class="session-side">
          <Moments
            summary={summary}
            tick={playback.tick}
            picked={picked}
            ticksPerSecond={tps}
            onJump={jump}
          />
          <InArena record={record} playback={playback} />
        </aside>
      </main>
    </>
  );
}

/**
 * "Momentos": each jumps the replay to it. The one asked for is outlined; the
 * ones the replay's time is on are filled, and the list scrolls along with
 * them, back to the top before the first. Until the replay reaches the one
 * asked for, the list stays on that one (D48).
 */
function Moments(props: {
  summary: BattleSummary;
  tick: number;
  picked: number | null;
  ticksPerSecond: number;
  onJump(tick: number): void;
}) {
  const { summary, picked } = props;
  const current = currentMoments(summary.moments, props.tick);
  const ahead = picked !== null && props.tick < picked;
  const shown = ahead
    ? summary.moments.findIndex((m) => m.tick === picked)
    : (current?.[1] ?? -1);
  const list = useRef<HTMLOListElement>(null);
  // Only when the one to show changes: in between, the list is the reader's.
  useEffect(() => {
    const box = list.current;
    if (box === null) return;
    const item = box.children[shown] as HTMLElement | undefined;
    box.scrollTop =
      item === undefined
        ? 0
        : item.offsetTop - (box.clientHeight - item.offsetHeight) / 2;
  }, [shown]);
  return (
    <section class="battle-panel session-moments-panel">
      <h2>Momentos</h2>
      {summary.moments.length === 0 ? (
        <p class="battle-hint">Nenhum momento nesta batalha.</p>
      ) : (
        <ol class="session-moments" ref={list}>
          {summary.moments.map((moment, i) => {
            const on = current !== null && i >= current[0] && i <= current[1];
            const asked = moment.tick === picked;
            const classes = [
              "ghost",
              on && "session-current",
              asked && "session-picked",
            ];
            return (
              <li key={i}>
                <button
                  class={classes.filter(Boolean).join(" ")}
                  aria-current={on ? "true" : undefined}
                  aria-pressed={asked}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => props.onJump(moment.tick)}
                >
                  <span class="battle-time">
                    {timeText(moment.tick, props.ticksPerSecond)}
                  </span>
                  <span>
                    <Parts parts={momentParts(summary, moment)} />
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** Space stays the player's on the timeline; a text field keeps its own. */
function isOtherField(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement && target.type === "range") {
    return false;
  }
  return isFormField(target);
}

/** A button that leaves the keyboard to the player: Space plays and pauses. */
function ControlButton(props: {
  label?: string;
  active?: boolean;
  onClick(): void;
  children: string;
}) {
  return (
    <button
      type="button"
      class={props.active ? "active" : undefined}
      aria-pressed={props.active}
      aria-label={props.label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

function Stage({
  playback,
  summary,
}: {
  playback: Playback;
  summary: BattleSummary;
}) {
  const humans = new Set(
    summary.participants
      .filter((p) => p.player !== null)
      .map((p) => p.participant),
  );
  return (
    <ReplayArena
      hud
      humans={humans}
      arena={playback.replay.arena}
      params={playback.params}
      screen={playback.screen}
      glideMs={1000 / playback.params.tick.ticksPerSecond / playback.speed}
    />
  );
}

/** "Na arena (como na batalha)": who is still in it, by side. */
function InArena({ record, playback }: Loaded) {
  const { summary, log } = record;
  const here = playback.screen.current.participants;
  const sides = [...new Set(summary.participants.map((p) => p.side))];
  return (
    <section
      class={
        summary.participants.length > CROWD
          ? "battle-panel session-here session-crowded"
          : "battle-panel session-here"
      }
    >
      <h2>Na arena</h2>
      <div class="session-here-sides">
        {sides.map((side) => (
          <div key={side}>
            <h3 style={{ color: sideColor(side) }}>Lado {sideLetter(side)}</h3>
            <ul class="battle-roster">
              {summary.participants
                .filter((p) => p.side === side)
                .map((who, place) => {
                  const p = here.find((q) => q.id === who.participant);
                  if (p === undefined) return null;
                  const setup = log.setup.sides[side]?.[place];
                  return (
                    <li key={p.id}>
                      <span style={{ color: sideColor(side) }}>
                        <Glyph
                          glyph={DNA_GLYPHS[p.dna]}
                          human={who.player !== null}
                        />{" "}
                        {p.name}
                      </span>
                      <span class="battle-hint">
                        {who.player !== null
                          ? "jogador"
                          : setup === undefined
                            ? "IA"
                            : `IA ${REACTION_LABELS[setup.reaction]}`}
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
      </div>
    </section>
  );
}
