// What the session screen says (M2 combat mode spec S-1, D32; plan section
// 7.6) and how it orders its cards, apart from the components so it can be
// tested.

import { BattleVersionError } from "@geometrix/battle";
import type {
  Badge,
  BattleSummary,
  RoomBattleListing,
} from "@geometrix/protocol";
import { DNA_GLYPHS, sideLetter } from "../../battle/labels.ts";
import { duration } from "../../format.ts";
import { ApiError } from "../../api.ts";
import { roomLabel } from "../location.ts";
import { badgeName, formatText, summarySizes } from "../format.ts";
import { roomHttpText } from "../texts.ts";

/** "Sessão da sala K7Q2 M9XA 4T3B · 12 batalhas · 6 jogadores". */
export function sessionTitle(
  code: string,
  battles: number,
  players: number,
  title: string | null = null,
): string {
  const count = battles === 1 ? "1 batalha" : `${battles} batalhas`;
  const people = players === 1 ? "1 jogador" : `${players} jogadores`;
  return `Sessão da sala ${roomLabel(code, title)} · ${count} · ${people}`;
}

/** How many of the session's battles have each kind of badge (D32). */
export function badgeCounts(
  battles: readonly RoomBattleListing[],
): Map<Badge["kind"], number> {
  const counts = new Map<Badge["kind"], number>();
  for (const { summary } of battles) {
    for (const kind of new Set(summary.badges.map((b) => b.kind))) {
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
  }
  return counts;
}

/** A battle's badges, the rarest in the session first, then as earned. */
export function rankedBadges(
  summary: BattleSummary,
  counts: ReadonlyMap<Badge["kind"], number>,
): Badge[] {
  return [...summary.badges].sort(
    (a, b) =>
      (counts.get(a.kind) ?? 0) - (counts.get(b.kind) ?? 0) || a.tick - b.tick,
  );
}

/**
 * The session screen's two groups (plan 7.6, note 2): the battles with a
 * badge, the rarest badge first, then the newest; and the others, newest
 * first.
 */
export function cardGroups(battles: readonly RoomBattleListing[]): {
  standouts: RoomBattleListing[];
  others: RoomBattleListing[];
} {
  const counts = badgeCounts(battles);
  const rarest = ({ summary }: RoomBattleListing) =>
    Math.min(...summary.badges.map((b) => counts.get(b.kind)!));
  const newest = [...battles].sort((a, b) => b.n - a.n);
  return {
    standouts: newest
      .filter((b) => b.summary.badges.length > 0)
      .sort((a, b) => rarest(a) - rarest(b)),
    others: newest.filter((b) => b.summary.badges.length === 0),
  };
}

export const shortWinner = (winnerSide: number | null): string =>
  winnerSide === null ? "empate" : `venceu ${sideLetter(winnerSide)}`;

/**
 * "#7 · 3 × 3 · 1:42 · venceu A"; without the battle's tick rate yet, no
 * duration.
 */
export function cardLine(
  battle: RoomBattleListing,
  ticksPerSecond: number | null,
): string {
  const { n, summary } = battle;
  return [
    `#${n}`,
    formatText(summarySizes(summary)),
    ...(ticksPerSecond === null
      ? []
      : [duration(summary.ticks / ticksPerSecond)]),
    shortWinner(summary.winnerSide),
  ].join(" · ");
}

export type CardName = { glyph: string; name: string; human: boolean };

/** Per side, its letter and participants, as a card names them. */
export function cardSides(
  summary: BattleSummary,
): { side: number; letter: string; names: CardName[] }[] {
  return summarySizes(summary).map((_, side) => ({
    side,
    letter: sideLetter(side),
    names: summary.participants
      .filter((p) => p.side === side)
      .map((p) => ({
        glyph: DNA_GLYPHS[p.dna],
        name: p.name,
        human: p.player !== null,
      })),
  }));
}

/** Why a battle shows no replay. */
export function coverError(error: unknown): string {
  if (error instanceof BattleVersionError) {
    return "sem replay: outra versão da batalha";
  }
  return error instanceof ApiError
    ? roomHttpText(error.code)
    : "sem replay: o registro não abre";
}

/** "triple kill · ■ Elias"; "sem baixas" names nobody (plan 7.6, note 2). A bot
 * says so: "último de pé · ● Taro (bot)". */
export function cardBadge(badge: Badge, summary: BattleSummary): string {
  if (badge.kind === "flawless") return badgeName(badge);
  const who = summary.participants.find(
    (p) => p.participant === badge.participant,
  );
  if (who === undefined) return badgeName(badge);
  const bot = who.player === null ? " (bot)" : "";
  return `${badgeName(badge)} · ${DNA_GLYPHS[who.dna]} ${who.name}${bot}`;
}
