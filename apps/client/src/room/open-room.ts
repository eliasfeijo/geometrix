// The open room's texts and rules on the page (M2 friends' playtest spec
// section 11, D15, D21-D24): its own start's countdown, the away notice, the
// questionnaire's invite and the recording notice.

import type { RoomPlayerView, RoomView } from "@geometrix/protocol";

/** D24, on the open room's name form. */
export const RECORDING_NOTICE =
  "As batalhas são gravadas e seu nome aparece no placar e nas gravações. É um teste.";

/** D21: why one is watching again. */
export const AWAY_NOTICE =
  'Você voltou a assistir: não houve nenhum comando seu na última batalha. "Jogar" te traz de volta.';

/** D15: the countdown to the room's own start, whole seconds up. */
export function autoStartText(at: number, now: number): string {
  const seconds = Math.max(0, Math.ceil((at - now) / 1000));
  return `A próxima batalha começa sozinha em ${seconds} s.`;
}

/** D23: the invite after one's `after`-th battle played. */
export function inviteText(battles: number): string {
  return `Você já jogou ${battles} batalhas. Topa responder o questionário? Leva uns minutos e ajuda muito.`;
}

/** Battles a player played in the room, from the score. */
export function battlesPlayed(view: RoomView, player: number): number {
  return view.score.find((r) => r.player === player)?.battles ?? 0;
}

/**
 * D23: whether the invite shows: the open room's count reached, not
 * answered yet and not set aside on this browser.
 */
export function invites(
  view: RoomView,
  player: number,
  after: number | null,
  answered: boolean,
  setAside: boolean,
): boolean {
  if (after === null || answered || setAside) return false;
  return battlesPlayed(view, player) >= after;
}

const INVITE_KEY = "geometrix.room.invite";

/** The invite set aside, per room and player, on this browser (D23: once). */
export function inviteSetAside(
  storage: Storage,
  code: string,
  player: number,
): boolean {
  return storage.getItem(`${INVITE_KEY}.${code}.${player}`) !== null;
}

export function setInviteAside(
  storage: Storage,
  code: string,
  player: number,
): void {
  storage.setItem(`${INVITE_KEY}.${code}.${player}`, "1");
}

/** "Na sala" without the players the admin removed (D22). */
export function present(view: RoomView): RoomPlayerView[] {
  return view.players.filter((p) => !p.removed);
}
