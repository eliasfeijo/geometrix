// A room's link with no token stored for it (M2 combat mode spec V-2, U-1;
// plan section 7.1): the name, asked once, then the room as a spectator. And
// the pages of a room that is not there or has closed.

import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { ApiError, serverConfig } from "../api.ts";
import { loadName, saveName } from "../session.ts";
import { joinRoom } from "./api.ts";
import { codeText, guestName, saveRoomToken } from "./location.ts";
import { RECORDING_NOTICE } from "./open-room.ts";
import { roomHttpText } from "./texts.ts";
import "./room.css";

export function RoomShell(props: {
  code: string;
  onLeave(): void;
  children: ComponentChildren;
}) {
  return (
    <main class="lobby">
      <header class="room-entry-head">
        <button class="ghost" onClick={props.onLeave}>
          ← Início
        </button>
        <h1>geometrix · Sala {codeText(props.code)}</h1>
      </header>
      <section class="panel room-entry">{props.children}</section>
    </main>
  );
}

export function RoomEntry(props: {
  code: string;
  slot: string;
  message: string | null;
  onJoined(token: string): void;
  /** A closed room's session stays readable (S-5). */
  onSession(): void;
  onLeave(): void;
}) {
  const [name, setName] = useState(() => loadName(window.localStorage));
  const [error, setError] = useState(props.message);
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  // P's D24: the open room says it records before one enters.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    serverConfig().then(
      (config) => setOpen(config.openRoom === props.code.toLowerCase()),
      () => {},
    );
  }, [props.code]);
  const submit = async (event: Event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token } = await joinRoom(props.code, { name: guestName(name) });
      saveName(window.localStorage, name.trim());
      saveRoomToken(window.localStorage, props.slot, props.code, token);
      props.onJoined(token);
    } catch (e) {
      const reason = e instanceof ApiError ? e.code : "http";
      setError(roomHttpText(reason));
      setClosed(reason === "roomClosed");
      setBusy(false);
    }
  };
  return (
    <RoomShell code={props.code} onLeave={props.onLeave}>
      <form onSubmit={(e) => void submit(e)}>
        <label class="field">
          <span>Seu nome</span>
          <input
            value={name}
            maxLength={32}
            placeholder="convidado"
            onInput={(e) => setName(e.currentTarget.value)}
          />
        </label>
        {open && <p class="room-recording">{RECORDING_NOTICE}</p>}
        <p>
          <button class="primary" disabled={busy}>
            Entrar na sala
          </button>
        </p>
        {error !== null && <p class="error">{error}</p>}
        {closed && (
          <p>
            <button type="button" onClick={props.onSession}>
              Ver a sessão
            </button>
          </p>
        )}
      </form>
    </RoomShell>
  );
}
