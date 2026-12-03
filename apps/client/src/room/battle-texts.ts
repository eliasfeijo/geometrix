// What the room's battle screen says (M2 combat mode spec U-4, D18; plan
// section 7.4), in Portuguese and apart from the components so it can be
// tested.

import type { Dna } from "@geometrix/battle";
import type {
  BattleSummary,
  ParticipantSummary,
  RoomSeat,
  RoomView,
} from "@geometrix/protocol";
import { LAB_SIDES, type SideStyle } from "../battle/arena-view.tsx";
import { DNA_GLYPHS, OUTCOME_LABELS, sideLetter } from "../battle/labels.ts";
import { REACTION_LABELS } from "../lab/labels.ts";
import { formatText, playerName } from "./format.ts";
import type { RoomScreen, RoomScreenHold } from "./store.ts";

/** The sides by letter, as the lab's; nobody flees here (D18). */
export const ROOM_SIDES: SideStyle = {
  ...LAB_SIDES,
  idle: (seconds) => `sem dano: empate em ${seconds} s`,
  noWinner: "fim: empate",
};

/** "3 × 3": the places of each side of a battle on screen. */
export function seatFormat(seats: readonly RoomSeat[]): string {
  const sizes: number[] = [];
  for (const s of seats) sizes[s.side] = (sizes[s.side] ?? 0) + 1;
  return formatText(sizes);
}

/** "Batalha #8 · 3 × 3 · arena 3x3" (plan 7.4, note 1). */
export function battleTitle(screen: RoomScreen, arenaLabel: string): string {
  return `Batalha #${screen.battle} · ${seatFormat(screen.seats)} · arena ${arenaLabel}`;
}

/** The help line over the arena (note 3). */
export function helpText(player: { name: string; dna: Dna } | null): string {
  return player === null
    ? "Você assiste. H mostra os controles."
    : `Você joga com ${player.name} (${DNA_GLYPHS[player.dna]}). H mostra os controles · P pausa para todos.`;
}

/** "sem dano há 3 s · empate em 27 s" (note 4). */
export function idleText(idle: number, left: number): string {
  return `sem dano há ${idle} s · empate em ${left} s`;
}

/**
 * The pause's banner (note 9): who paused and the state; `canResume` for who
 * plays a participant. `now` in the hold's ms.
 */
export function bannerText(
  hold: RoomScreenHold,
  who: string,
  now: number,
  pauseCountdownMs: number,
  canResume: boolean,
): string {
  const seconds =
    hold.endsAt === null
      ? 0
      : Math.max(1, Math.ceil((hold.endsAt - now) / 1000));
  switch (hold.state) {
    case "pausing":
      return `${who} pausou · pausando em ${seconds} s`;
    case "paused":
      return canResume
        ? `PAUSA · ${who} pausou · P retoma (contagem de ${pauseCountdownMs / 1000} s)`
        : `PAUSA · ${who} pausou`;
    case "resuming":
      return `PAUSA · ${who} pausou · retomando em ${seconds} s`;
  }
}

/** Who plays a participant, in "Na arena" (note 5, D22). */
export function whoText(
  seat: RoomSeat,
  view: RoomView,
  me: number,
  training: boolean,
): string {
  if (seat.player === null) {
    return seat.reaction === null
      ? "IA"
      : `IA ${REACTION_LABELS[seat.reaction]}`;
  }
  if (seat.player === me) return "você";
  const player = view.players.find((p) => p.id === seat.player);
  return training || player?.connected !== false ? "jogador" : "desconect.";
}

/** The pauser's name. */
export const pauserName = (view: RoomView, hold: RoomScreenHold) =>
  playerName(view, hold.by);

/** "Venceu o lado A", or the draw and why (note 11, D18). */
export function resultTitle(summary: BattleSummary): string {
  if (summary.winnerSide !== null) {
    return `Venceu o lado ${sideLetter(summary.winnerSide)}`;
  }
  return summary.participants.some((p) => p.outcome === "escapedIdle")
    ? "Empate · inatividade"
    : "Empate";
}

/** How long the verdict stands alone over the arena before the table (D40). */
export const ANNOUNCE_MS = 2000;

/** "Lia · Rui de pé": the winning side's creeps still up, or null. */
export function standingNames(summary: BattleSummary): string | null {
  const up = summary.participants.filter(
    (p) => p.side === summary.winnerSide && p.outcome === "won",
  );
  return up.length === 0 ? null : `${up.map((p) => p.name).join(" · ")} de pé`;
}

/** An outcome in the room's table: nobody flees, an idle end is a draw. */
export function outcomeText(outcome: ParticipantSummary["outcome"]): string {
  return outcome === "escapedIdle" ? "empate" : OUTCOME_LABELS[outcome];
}

/** The result table's countdown back to the room, whole seconds. */
export function backSeconds(at: number, now: number, resultMs: number): number {
  return Math.max(0, Math.ceil((at + resultMs - now) / 1000));
}

/**
 * The DNAs of a training, one's own and the bot's, to start it again: from
 * the view while both are in the arena, else from its result.
 */
export function trainingDnas(
  screen: RoomScreen,
  summary: BattleSummary | null,
): { dna: Dna; botDna: Dna } | null {
  const dnaOf = (seat: RoomSeat | undefined) =>
    screen.current.participants.find((p) => p.id === seat?.participant)?.dna ??
    summary?.participants.find((p) => p.participant === seat?.participant)?.dna;
  const dna = dnaOf(screen.seats.find((s) => s.player !== null));
  const botDna = dnaOf(screen.seats.find((s) => s.player === null));
  return dna === undefined || botDna === undefined ? null : { dna, botDna };
}

/** "Treino · ▲ você × ● bot fácil · não conta no placar". */
export function trainingTitle(dnas: { dna: Dna; botDna: Dna } | null): string {
  const fight =
    dnas === null
      ? ""
      : ` · ${DNA_GLYPHS[dnas.dna]} você × ${DNA_GLYPHS[dnas.botDna]} bot fácil`;
  return `Treino${fight} · não conta no placar`;
}
