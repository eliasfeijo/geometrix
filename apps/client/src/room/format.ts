// What the room screen says (M2 combat mode plan section 7.2), in Portuguese
// and apart from the components so it can be tested.

import type {
  Badge,
  BattleSummary,
  Place,
  RoomArena,
  RoomForm,
  RoomPlayerView,
  RoomView,
  ScoreRow,
} from "@geometrix/protocol";
import { DNA_GLYPHS, sideLetter } from "../battle/labels.ts";
import { duration } from "../format.ts";
import { DNA_LABELS, PRESET_LABELS, REACTION_LABELS } from "../lab/labels.ts";

/** "3 × 3", "1 × 1 × 1": the places of each side. */
export function formatText(sizes: readonly number[]): string {
  return sizes.join(" × ");
}

export const formSizes = (form: RoomForm) => form.sides.map((s) => s.length);

export function arenaText(arenas: readonly RoomArena[], name: string): string {
  const arena = arenas.find((a) => a.name === name);
  return arena === undefined
    ? name
    : `${arena.label} (${arena.width} × ${arena.height})`;
}

export function emptyPlaces(form: RoomForm): { side: number; place: number }[] {
  return form.sides.flatMap((places, side) =>
    places.flatMap((p, place) =>
      p.kind === "human" && p.player === null ? [{ side, place }] : [],
    ),
  );
}

/** Where the next battle stands, on the right of its title. */
export function nextState(view: RoomView): string {
  if (view.phase === "running") return "em andamento";
  if (view.startIssue === null) return "pronta";
  if (view.startIssue === "arenaDoesNotFit") return "a arena não cabe";
  const empty = emptyPlaces(view.form).length;
  return empty === 1 ? "falta 1 jogador" : `faltam ${empty} jogadores`;
}

/** "● Taro · bot · atirador · difícil". */
export function botText(
  place: Extract<Place, { kind: "bot" }>,
  name: string,
): string {
  return `${DNA_GLYPHS[place.dna]} ${name} · bot · ${PRESET_LABELS[place.preset]} · ${REACTION_LABELS[place.reaction]}`;
}

export const dnaText = (dna: keyof typeof DNA_LABELS) =>
  `${DNA_GLYPHS[dna]} ${DNA_LABELS[dna]}`;

export function playerName(view: RoomView, id: number): string {
  return view.players.find((p) => p.id === id)?.name ?? "?";
}

/** The place a player has in the next battle, or null. */
export function placeOf(
  form: RoomForm,
  player: number,
): {
  side: number;
  place: number;
  at: Extract<Place, { kind: "human" }>;
} | null {
  for (const [side, places] of form.sides.entries()) {
    for (const [place, at] of places.entries()) {
      if (at.kind === "human" && at.player === player) {
        return { side, place, at };
      }
    }
  }
  return null;
}

/** The line under "Jogar" and "Assistir": where one stands. */
export function standingText(view: RoomView, me: RoomPlayerView): string {
  const seat = placeOf(view.form, me.id);
  if (seat !== null) {
    const where = `Você está no lado ${sideLetter(seat.side)} da próxima batalha.`;
    return seat.at.locked
      ? `${where} O DNA do seu lugar está travado.`
      : `${where} Troque o DNA até o início.`;
  }
  return me.mode === "watch"
    ? "Você assiste à próxima batalha."
    : "Esperando um lugar livre.";
}

/** A player's mode as "Na sala" shows it. */
export function modeText(view: RoomView, player: RoomPlayerView): string {
  if (!player.connected) return "desconectado";
  if (view.training.includes(player.id)) return "treinando";
  return player.mode === "play" ? "jogando" : "assistindo";
}

export type RttBand = "good" | "fair" | "bad" | "none";

/** Green under 80 ms, amber up to 150, red above (plan 7.2, note 5). */
export function rttBand(player: RoomPlayerView): RttBand {
  if (!player.connected || player.rttMs === null) return "none";
  if (player.rttMs < 80) return "good";
  return player.rttMs <= 150 ? "fair" : "bad";
}

export function rttText(player: RoomPlayerView): string {
  return player.connected && player.rttMs !== null ? `${player.rttMs} ms` : "—";
}

/** The score by wins, then kills (D19; plan 7.2, note 8). */
export function sortedScore(score: readonly ScoreRow[]): ScoreRow[] {
  return [...score].sort(
    (a, b) => b.wins - a.wins || b.kills - a.kills || a.player - b.player,
  );
}

export function scoreTitle(battles: number): string {
  return battles === 1 ? "Placar · 1 batalha" : `Placar · ${battles} batalhas`;
}

const KILL_NAMES = ["", "", "double", "triple", "quadra", "penta"];

/** "triple kill", "último de pé": what a badge is called (D32). */
export function badgeName(badge: Badge): string {
  switch (badge.kind) {
    case "multiKill":
      return KILL_NAMES[badge.count] !== undefined
        ? `${KILL_NAMES[badge.count]} kill`
        : `${badge.count} kills`;
    case "loneWinner":
      return "último de pé";
    case "duelistCombo":
      return "combo do duelista";
    case "oneAgainstMany":
      return `sozinho: ${badge.count} kills`;
    case "flawless":
      return "sem baixas";
  }
}

/** "triple kill (Elias)": a badge and who earned it (D32). */
export function badgeText(badge: Badge, summary: BattleSummary): string {
  if (badge.kind === "flawless") {
    return `${badgeName(badge)} (lado ${sideLetter(badge.side)})`;
  }
  const who =
    summary.participants.find((p) => p.participant === badge.participant)
      ?.name ?? "?";
  return `${badgeName(badge)} (${who})`;
}

/** The sides' sizes of a battle that ran. */
export function summarySizes(summary: BattleSummary): number[] {
  const sizes: number[] = [];
  for (const p of summary.participants) {
    sizes[p.side] = (sizes[p.side] ?? 0) + 1;
  }
  return sizes;
}

export function winnerText(winnerSide: number | null): string {
  return winnerSide === null
    ? "empate"
    : `venceu o lado ${sideLetter(winnerSide)}`;
}

/** "#7 · 3 × 3 · venceu o lado A · 1:42" (plan 7.2, note 9). */
export function lastBattleText(
  battle: number,
  summary: BattleSummary,
  ticksPerSecond: number,
): string {
  const time = duration(summary.ticks / ticksPerSecond);
  return `#${battle} · ${formatText(summarySizes(summary))} · ${winnerText(summary.winnerSide)} · ${time}`;
}
