// The next battle as a player sees it (M2 combat mode spec U-2, D15; plan
// section 7.2, notes 2 to 4): the format and arena, each side's places and
// one's own DNA picker.

import { Glyph } from "./creep-name.tsx";
import { botName } from "@geometrix/protocol";
import { DNAS, type Dna } from "@geometrix/battle";
import type { Place } from "@geometrix/protocol";
import { sideColor } from "../battle/arena-view.tsx";
import { DNA_GLYPHS, sideLetter } from "../battle/labels.ts";
import { useRoom, useRoomView } from "./context.ts";
import {
  arenaText,
  botText,
  dnaText,
  formatText,
  formSizes,
  nextState,
  playerName,
} from "./format.ts";

export function NextBattleHead() {
  const room = useRoomView();
  if (room === null) return null;
  const { view, info } = room;
  return (
    <div class="room-next-head">
      <h2>
        Próxima batalha
        <span class="muted">
          {" "}
          {formatText(formSizes(view.form))} · arena{" "}
          {arenaText(info.arenas, view.form.arena)}
        </span>
      </h2>
      <span class="room-state">{nextState(view)}</span>
    </div>
  );
}

export function PlaceList() {
  const room = useRoomView();
  if (room === null) return null;
  return (
    <section class="panel">
      <NextBattleHead />
      <div class="room-sides">
        {room.view.form.sides.map((places, side) => (
          <div key={side} class="room-side">
            <h3 style={{ color: sideColor(side) }}>Lado {sideLetter(side)}</h3>
            <ul>
              {places.map((place, i) => (
                <PlaceLine key={i} place={place} side={side} index={i} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function PlaceLine({
  place,
  side,
  index,
}: {
  place: Place;
  side: number;
  index: number;
}) {
  const { control } = useRoom();
  const room = useRoomView()!;
  const { view, me } = room;
  if (place.kind === "bot") {
    return <li>{botText(place, botName(view.code, side, index))}</li>;
  }
  const locked = place.locked ? " · travado" : "";
  if (place.player === null) {
    return (
      <li class="muted">
        {DNA_GLYPHS[place.dna]} lugar livre (humano){locked}
      </li>
    );
  }
  const own = place.player === me.id;
  return (
    <li class={own ? "room-own-place" : undefined}>
      <span>
        <Glyph glyph={DNA_GLYPHS[place.dna]} human />{" "}
        {playerName(view, place.player)}
        {own && " (você)"}
      </span>
      {own && !place.locked ? (
        <select
          aria-label="Seu DNA"
          value={place.dna}
          disabled={view.phase === "running"}
          onChange={(e) =>
            void control.send({
              type: "pickDna",
              dna: e.currentTarget.value as Dna,
            })
          }
        >
          {DNAS.map((dna) => (
            <option key={dna} value={dna}>
              {dnaText(dna)}
            </option>
          ))}
        </select>
      ) : (
        <span class="muted">
          {dnaText(place.dna)}
          {locked}
        </span>
      )}
    </li>
  );
}
