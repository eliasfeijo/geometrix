// The room (M2 combat mode spec U-2, D25; plan sections 7.2 and 7.5): the code
// and its link, the next battle's places, "Jogar" and "Assistir", the score,
// the last battle, who is in the room and the controls card.

import { useEffect, useState } from "preact/hooks";
import { isFormField } from "../battle/use-battle-keys.ts";
import { cardSeen, saveCardSeen } from "./card-seen.ts";
import { AdminForm } from "./admin-form.tsx";
import { useRoom, useRoomView } from "./context.ts";
import { CardOverlay, ControlsCard } from "./controls-card.tsx";
import { modeText, placeOf, rttText, standingText } from "./format.ts";
import { roomLabel, roomLink } from "./location.ts";
import { PlaceList } from "./places.tsx";
import { LastBattle, PlayerList, ScoreTable } from "./players.tsx";
import { QuestionnaireDialog } from "./questionnaire.tsx";
import { RulesPanel } from "./rules-panel.tsx";
import { TrainingDialog } from "./training.tsx";

const STATUS_TEXTS = {
  connecting: "conectando…",
  open: "conectado",
  reconnecting: "reconectando…",
  closed: "desconectado",
} as const;

export function RoomScreen() {
  const room = useRoomView();
  // D42: the card is up on this browser's first visit, until closed.
  const [large, setLarge] = useState(() => !cardSeen(window.localStorage));
  useEffect(() => {
    if (large) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyH" || e.repeat || isFormField(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      setLarge(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [large]);
  if (room === null) return null;
  const { view, info, me, admin } = room;
  const card = {
    params: view.params,
    pauseCountdownMs: info.pauseCountdownMs,
    dna: placeOf(view.form, me.id)?.at.dna ?? null,
  };
  const close = () => {
    saveCardSeen(window.localStorage);
    setLarge(false);
  };
  return (
    <div class="room">
      <RoomBar />
      <div class="room-body">
        <div class="room-main">
          {admin ? <AdminForm /> : <PlaceList />}
          <PlayActions />
          {admin && <PlayerList />}
          <ScoreTable />
          <LastBattle />
        </div>
        <aside class="room-side-column">
          {admin ? (
            <RulesPanel onControls={() => setLarge(true)} />
          ) : (
            <>
              <PlayerList />
              <section class="panel room-card-column">
                <button onClick={() => setLarge(true)}>
                  Ver grande <kbd>H</kbd>
                </button>
                <ControlsCard {...card} />
              </section>
            </>
          )}
        </aside>
      </div>
      {large && <CardOverlay {...card} dim modal onClose={close} />}
    </div>
  );
}

/** The code, "copiar link" and one's own name, mode and connection. */
export function RoomBar() {
  const { code, store, leave } = useRoom();
  const room = useRoomView();
  const [copied, setCopied] = useState(false);
  if (room === null) return null;
  const { view, me, admin } = room;
  const copy = () => {
    const link = roomLink(window.location, code);
    // Without a clipboard (plain http on another machine) the link is shown.
    const shown = () => window.prompt("Link da sala", link);
    if (navigator.clipboard === undefined) {
      shown();
      return;
    }
    navigator.clipboard.writeText(link).then(() => setCopied(true), shown);
  };
  return (
    <header class="top-bar">
      <button class="ghost" onClick={leave}>
        ← Início
      </button>
      <strong>Sala {roomLabel(code, view.title)}</strong>
      <button onClick={copy}>{copied ? "copiado" : "copiar link"}</button>
      <span class="spacer" />
      <span>
        {admin && "★ "}
        {me.name}
        {admin && " · admin"} · {modeText(view, me)} ·{" "}
        <span class={`connection connection-${store.status.value}`}>
          {STATUS_TEXTS[store.status.value]}
        </span>{" "}
        · {rttText(me)}
      </span>
    </header>
  );
}

/** "Jogar" and "Assistir", and where one stands (notes 4 and 6). */
export function PlayActions() {
  const { control, openSession } = useRoom();
  const room = useRoomView();
  const [dialog, setDialog] = useState<"train" | "questions" | null>(null);
  if (room === null) return null;
  const { view, me } = room;
  const mode = (value: "play" | "watch", label: string) => (
    <button
      class={me.mode === value ? "active" : undefined}
      aria-pressed={me.mode === value}
      onClick={() => void control.send({ type: "setMode", mode: value })}
    >
      {label}
    </button>
  );
  const fighting =
    view.phase === "running" && placeOf(view.form, me.id) !== null;
  const close = () => setDialog(null);
  return (
    <section class="panel room-actions">
      <div class="room-buttons">
        {mode("play", "Jogar")}
        {mode("watch", "Assistir")}
        <span class="room-gap" />
        <button
          disabled={fighting}
          title={fighting ? "Você está na batalha" : undefined}
          onClick={() => setDialog("train")}
        >
          Treinar
        </button>
        <button onClick={() => setDialog("questions")}>Questionário</button>
        <button onClick={() => openSession(null)}>Sessão</button>
      </div>
      <p class="muted">{standingText(view, me)}</p>
      {dialog === "train" && <TrainingDialog onClose={close} />}
      {dialog === "questions" && <QuestionnaireDialog onClose={close} />}
    </section>
  );
}
