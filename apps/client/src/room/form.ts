// The admin's edits of the next battle's form (M2 combat mode spec U-3, D13,
// D14, V-6; plan section 7.3): the format shortcuts, sides and places, bots
// and the arenas that fit. Pure: each returns a new form, which goes to the
// room whole (setForm); seats are the room's, so the players in it are
// ignored there.

import { DEFAULT_PRESETS, DNAS, type Dna } from "@geometrix/battle";
import type {
  Place,
  RoomArena,
  RoomCommand,
  RoomForm,
  RoomPlayerView,
  RoomPreset,
  RoomView,
} from "@geometrix/protocol";
import { sideLetter } from "../battle/labels.ts";
import { emptyPlaces, formSizes, placeOf } from "./format.ts";

export type Shortcut = { label: string; sizes: number[]; arena: string };

/** One per preset arena (plan section 3). */
export const SHORTCUTS: readonly Shortcut[] = [
  { label: "1×1", sizes: [1, 1], arena: "duelo-1x1" },
  { label: "3×3", sizes: [3, 3], arena: "3x3" },
  { label: "5×5", sizes: [5, 5], arena: "5x5" },
  { label: "1×1×1", sizes: [1, 1, 1], arena: "tres-1x1x1" },
  { label: "3×3×3", sizes: [3, 3, 3], arena: "tres-3x3x3" },
  { label: "5×5×5", sizes: [5, 5, 5], arena: "tres-5x5x5" },
];

/** A new human place: the DNAs in turn, by its position. */
export function newPlace(position: number): Place {
  return {
    kind: "human",
    player: null,
    dna: DNAS[position % DNAS.length]!,
    locked: false,
  };
}

/**
 * The shortcut's sides, every place human; a human place that was there keeps
 * its DNA and lock.
 */
export function shortcutForm(form: RoomForm, shortcut: Shortcut): RoomForm {
  return {
    arena: shortcut.arena,
    sides: shortcut.sizes.map((size, side) =>
      Array.from({ length: size }, (_, i) => {
        const was = form.sides[side]?.[i];
        return was?.kind === "human" ? was : newPlace(side + i);
      }),
    ),
  };
}

/** The shortcut the form is, or null after a change by hand ("livre"). */
export function shortcutOf(form: RoomForm): Shortcut | null {
  return (
    SHORTCUTS.find(
      (s) =>
        s.arena === form.arena &&
        s.sizes.length === form.sides.length &&
        form.sides.every(
          (places, i) =>
            places.length === s.sizes[i] &&
            places.every((p) => p.kind === "human"),
        ),
    ) ?? null
  );
}

/** V-7: zones for every side, and room in each for the largest side. */
export function fits(arena: RoomArena, sizes: readonly number[]): boolean {
  return (
    arena.zones >= sizes.length && arena.smallestZone >= Math.max(...sizes)
  );
}

export function fittingArenas(
  arenas: readonly RoomArena[],
  form: RoomForm,
): RoomArena[] {
  return arenas.filter((a) => fits(a, formSizes(form)));
}

/**
 * The form with an arena that fits it: its own, or the catalog's first that
 * does (the select lists no other).
 */
export function refit(form: RoomForm, arenas: readonly RoomArena[]): RoomForm {
  const fitting = fittingArenas(arenas, form);
  if (fitting.some((a) => a.name === form.arena)) return form;
  const first = fitting[0];
  return first === undefined ? form : { ...form, arena: first.name };
}

const withSides = (form: RoomForm, sides: Place[][]) => ({ ...form, sides });

export function setPlace(
  form: RoomForm,
  side: number,
  place: number,
  value: Place,
): RoomForm {
  return withSides(
    form,
    form.sides.map((places, s) =>
      s === side ? places.map((p, i) => (i === place ? value : p)) : places,
    ),
  );
}

/** A place changed to a bot (its DNA's preset, normal) or to a human. */
export function asKind(place: Place, kind: Place["kind"]): Place {
  if (kind === place.kind) return place;
  if (kind === "human") {
    return { kind, player: null, dna: place.dna, locked: false };
  }
  return {
    kind,
    dna: place.dna,
    preset: DEFAULT_PRESETS[place.dna] as RoomPreset,
    reaction: "normal",
  };
}

/** "Todos humanos" (D39): every place human; the human ones stay as they are. */
export function allHumans(form: RoomForm): RoomForm {
  return withSides(
    form,
    form.sides.map((places) => places.map((p) => asKind(p, "human"))),
  );
}

/**
 * "Todos bots" (D39): the open human places become bots; a seated player keeps
 * theirs.
 */
export function allBots(form: RoomForm): RoomForm {
  return withSides(
    form,
    form.sides.map((places) =>
      places.map((p) =>
        p.kind === "human" && p.player !== null ? p : asKind(p, "bot"),
      ),
    ),
  );
}

export function addPlace(form: RoomForm, side: number): RoomForm {
  return withSides(
    form,
    form.sides.map((places, s) =>
      s === side ? [...places, newPlace(side + places.length)] : places,
    ),
  );
}

export function removePlace(
  form: RoomForm,
  side: number,
  place: number,
): RoomForm {
  return withSides(
    form,
    form.sides.map((places, s) =>
      s === side ? places.filter((_, i) => i !== place) : places,
    ),
  );
}

export function addSide(form: RoomForm): RoomForm {
  return withSides(form, [...form.sides, [newPlace(form.sides.length)]]);
}

export function removeSide(form: RoomForm, side: number): RoomForm {
  return withSides(
    form,
    form.sides.filter((_, s) => s !== side),
  );
}

/**
 * The admin's DNA of a human place. A `setForm` keeps a seated player's pick,
 * so it goes through the lock, which sets it.
 */
export function humanDnaCommands(
  side: number,
  place: number,
  dna: Dna,
  locked: boolean,
): RoomCommand[] {
  const set: RoomCommand = { type: "lock", side, place, dna };
  return locked ? [set] : [set, { type: "lock", side, place, dna: null }];
}

/** Who "sentar:" offers: those who want to play and have no place. */
export function waitingPlayers(view: RoomView): RoomPlayerView[] {
  return view.players.filter(
    (p) => p.mode === "play" && placeOf(view.form, p.id) === null,
  );
}

/** Why "Iniciar batalha" is off, one reason at a time, or null. */
export function startReason(view: RoomView): string | null {
  const issue = view.startIssue;
  if (issue === null) return null;
  const no = "Não dá para iniciar:";
  if (issue === "arenaDoesNotFit") return `${no} a arena não cabe nos lados.`;
  if (issue === "humanPlaceEmpty") {
    const at = emptyPlaces(view.form)[0];
    if (at !== undefined) {
      return `${no} o lado ${sideLetter(at.side)}, lugar ${at.place + 1}, está sem jogador.`;
    }
  }
  return `${no} há uma batalha em andamento.`;
}
