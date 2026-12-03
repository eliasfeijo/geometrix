// The admin's form of the next battle (M2 combat mode spec U-3, D13; plan
// section 7.3, notes 1 to 5): start, the format shortcuts, the arena, the
// sides and their places, seat and free; clear the score and pass the role.

import { DNAS, REACTIONS, type Dna, type Reaction } from "@geometrix/battle";
import { ROOM_PRESETS } from "@geometrix/protocol/stream";
import type { Place, RoomForm, RoomPreset } from "@geometrix/protocol";
import { sideColor } from "../battle/arena-view.tsx";
import { sideLetter } from "../battle/labels.ts";
import { PRESET_LABELS, REACTION_LABELS } from "../lab/labels.ts";
import { useRoom, useRoomView } from "./context.ts";
import {
  addPlace,
  addSide,
  allBots,
  allHumans,
  asKind,
  fittingArenas,
  humanDnaCommands,
  refit,
  removePlace,
  removeSide,
  setPlace,
  SHORTCUTS,
  shortcutForm,
  shortcutOf,
  startReason,
  waitingPlayers,
} from "./form.ts";
import { arenaText, dnaText, nextState, playerName } from "./format.ts";

export function AdminForm() {
  const { control } = useRoom();
  const room = useRoomView();
  if (room === null) return null;
  const { view, info } = room;
  const { form, params } = view;
  const { maxSides } = params.limits;
  const send = (next: RoomForm) =>
    void control.send({ type: "setForm", form: refit(next, info.arenas) });
  const current = shortcutOf(form);
  const reason = startReason(view);
  return (
    <section class="panel room-form">
      <div class="room-next-head">
        <h2>
          Próxima batalha <span class="muted">{nextState(view)}</span>
        </h2>
        <button
          class="primary"
          disabled={reason !== null}
          onClick={() => void control.send({ type: "start" })}
        >
          Iniciar batalha
        </button>
      </div>
      <div class="room-buttons">
        <span class="room-label">Formato</span>
        {SHORTCUTS.map((s) => (
          <button
            key={s.label}
            class={current === s ? "active" : undefined}
            aria-pressed={current === s}
            onClick={() =>
              void control.send({
                type: "setForm",
                form: shortcutForm(form, s),
              })
            }
          >
            {s.label}
          </button>
        ))}
        {current === null && <span class="muted">livre</span>}
      </div>
      <div class="room-buttons">
        <span class="room-label">Lugares</span>
        <button onClick={() => send(allHumans(form))}>Todos humanos</button>
        <button onClick={() => send(allBots(form))}>Todos bots</button>
      </div>
      <label class="room-buttons">
        <span class="room-label">Arena</span>
        <select
          value={form.arena}
          onChange={(e) => send({ ...form, arena: e.currentTarget.value })}
        >
          {fittingArenas(info.arenas, form).map((a) => (
            <option key={a.name} value={a.name}>
              {arenaText(info.arenas, a.name)}
            </option>
          ))}
        </select>
        <span class="muted">só as que cabem nos lados</span>
      </label>
      <div class="room-sides">
        {form.sides.map((places, side) => (
          <div key={side} class="room-side">
            <div class="room-side-head">
              <h3 style={{ color: sideColor(side) }}>
                Lado {sideLetter(side)}
              </h3>
              {form.sides.length > 2 && (
                <button onClick={() => send(removeSide(form, side))}>
                  - lado
                </button>
              )}
            </div>
            <ul>
              {places.map((place, i) => (
                <AdminPlace
                  key={i}
                  place={place}
                  side={side}
                  index={i}
                  removable={places.length > 1}
                  send={send}
                />
              ))}
            </ul>
            {places.length < params.limits.maxPerSide && (
              <button onClick={() => send(addPlace(form, side))}>
                + lugar
              </button>
            )}
          </div>
        ))}
      </div>
      {form.sides.length < maxSides && (
        <p>
          <button onClick={() => send(addSide(form))}>+ lado</button>
        </p>
      )}
      {reason !== null && <p class="room-reason">{reason}</p>}
      <AdminCommands />
    </section>
  );
}

function AdminPlace(props: {
  place: Place;
  side: number;
  index: number;
  removable: boolean;
  send(form: RoomForm): void;
}) {
  const { control } = useRoom();
  const { view } = useRoomView()!;
  const { place, side, index } = props;
  const { form } = view;
  const set = (value: Place) => props.send(setPlace(form, side, index, value));
  const label = `lado ${sideLetter(side)}, lugar ${index + 1}`;
  const setDna = async (dna: Dna) => {
    if (place.kind === "bot") return set({ ...place, dna });
    for (const command of humanDnaCommands(side, index, dna, place.locked)) {
      if (!(await control.send(command))) return;
    }
  };
  return (
    <li class="room-place">
      <div class="room-place-row">
        <span class="muted">{index + 1}</span>
        <select
          aria-label={`Tipo, ${label}`}
          value={place.kind}
          onChange={(e) =>
            set(asKind(place, e.currentTarget.value as Place["kind"]))
          }
        >
          <option value="human">humano</option>
          <option value="bot">bot</option>
        </select>
        <select
          aria-label={`DNA, ${label}`}
          value={place.dna}
          onChange={(e) => void setDna(e.currentTarget.value as Dna)}
        >
          {DNAS.map((dna) => (
            <option key={dna} value={dna}>
              {dnaText(dna)}
            </option>
          ))}
        </select>
        {place.kind === "human" && (
          <label class="check">
            <input
              type="checkbox"
              checked={place.locked}
              onChange={(e) =>
                void control.send({
                  type: "lock",
                  side,
                  place: index,
                  dna: e.currentTarget.checked ? place.dna : null,
                })
              }
            />
            trava
          </label>
        )}
        {props.removable && (
          <button
            class="ghost"
            aria-label={`Tirar o ${label}`}
            title="Tirar o lugar"
            onClick={() => props.send(removePlace(form, side, index))}
          >
            ✕
          </button>
        )}
      </div>
      <div class="room-place-row room-place-who">
        {place.kind === "bot" ? (
          <>
            <select
              aria-label={`Gambits, ${label}`}
              value={place.preset}
              onChange={(e) =>
                set({ ...place, preset: e.currentTarget.value as RoomPreset })
              }
            >
              {ROOM_PRESETS.map((id) => (
                <option key={id} value={id}>
                  {PRESET_LABELS[id]}
                </option>
              ))}
            </select>
            <select
              aria-label={`Dificuldade, ${label}`}
              value={place.reaction}
              onChange={(e) =>
                set({ ...place, reaction: e.currentTarget.value as Reaction })
              }
            >
              {REACTIONS.map((r) => (
                <option key={r} value={r}>
                  {REACTION_LABELS[r]}
                </option>
              ))}
            </select>
          </>
        ) : place.player === null ? (
          <>
            <span class="muted">livre</span>
            <select
              aria-label={`Sentar, ${label}`}
              value=""
              onChange={(e) =>
                void control.send({
                  type: "seat",
                  player: Number(e.currentTarget.value),
                  side,
                  place: index,
                })
              }
            >
              <option value="" disabled>
                sentar:
              </option>
              {waitingPlayers(view).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </>
        ) : (
          <>
            <span>{playerName(view, place.player)}</span>
            <button
              onClick={() =>
                void control.send({ type: "free", side, place: index })
              }
            >
              liberar
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function AdminCommands() {
  const { control } = useRoom();
  const { view, me } = useRoomView()!;
  return (
    <div class="room-buttons room-admin-commands">
      <button
        onClick={() => {
          if (window.confirm("Zerar o placar da sala?")) {
            void control.send({ type: "clearScore" });
          }
        }}
      >
        Zerar placar
      </button>
      <label>
        Passar admin para:{" "}
        <select
          value=""
          onChange={(e) =>
            void control.send({
              type: "passAdmin",
              to: Number(e.currentTarget.value),
            })
          }
        >
          <option value="" disabled>
            escolha
          </option>
          {view.players
            .filter((p) => p.connected && p.id !== me.id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
    </div>
  );
}
