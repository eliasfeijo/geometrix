// What the session screen says (M2 combat mode spec S-1, D32; plan section
// 7.6) and how it orders its cards, apart from the components so it can be
// tested.

import { BattleVersionError } from "@geometrix/battle";
import {
  botsOnly,
  type Badge,
  type BadgeParams,
  type BattleSummary,
  type ParticipantSummary,
  type RoomBattleListing,
} from "@geometrix/protocol";
import { DNA_GLYPHS, sideLetter } from "../../battle/labels.ts";
import { duration } from "../../format.ts";
import { ApiError } from "../../api.ts";
import { roomName } from "../location.ts";
import { formatText, summarySizes } from "../format.ts";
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
  return `Sessão da ${roomName(code, title).replace(/^Sala/i, "sala")} · ${count} · ${people}`;
}

/** What a badge is worth (D56). */
export function badgeScore(badge: Badge, params: BadgeParams): number {
  const { scores } = params;
  switch (badge.kind) {
    case "multiKill":
      return (
        scores.multiKill + scores.extraKill * (badge.count - params.multiKill)
      );
    case "oneAgainstMany":
      return (
        scores.oneAgainstMany +
        scores.extraKill * (badge.count - params.oneAgainstManyKills)
      );
    default:
      return scores[badge.kind];
  }
}

/** A battle's badges, the worthiest first, then as earned. */
export function rankedBadges(
  summary: BattleSummary,
  params: BadgeParams,
): Badge[] {
  return [...summary.badges].sort(
    (a, b) => badgeScore(b, params) - badgeScore(a, params) || a.tick - b.tick,
  );
}

/**
 * The session screen's two groups (plan 7.6, note 2): the battles with a
 * badge, by their best badge's score, then by all of theirs, then the newest;
 * and the others, newest first.
 */
export function cardGroups(
  battles: readonly RoomBattleListing[],
  params: BadgeParams,
): { standouts: RoomBattleListing[]; others: RoomBattleListing[] } {
  const worth = ({ summary }: RoomBattleListing) =>
    summary.badges.map((b) => badgeScore(b, params));
  const best = (b: RoomBattleListing) => Math.max(...worth(b));
  const total = (b: RoomBattleListing) => worth(b).reduce((a, n) => a + n, 0);
  const newest = [...battles].sort((a, b) => b.n - a.n);
  return {
    standouts: newest
      .filter((b) => b.summary.badges.length > 0)
      .sort((a, b) => best(b) - best(a) || total(b) - total(a)),
    others: newest.filter((b) => b.summary.badges.length === 0),
  };
}

export type Standout = {
  battle: RoomBattleListing;
  badge: Badge;
  score: number;
};

export type Ranked = {
  /** Null for a bot. */
  player: number | null;
  /** As their last battle with a badge had it. */
  name: string;
  total: number;
  /** Their badges, the worthiest first, the newest first among equals. */
  earned: Standout[];
};

/** Who earned a badge: a side's goes to each of its (D56). */
function earners(badge: Badge, summary: BattleSummary): ParticipantSummary[] {
  return summary.participants.filter((p) =>
    badge.kind === "flawless"
      ? p.side === badge.side
      : p.participant === badge.participant,
  );
}

/**
 * The session's players and bots by the sum of their badges' points, then by
 * their best one, a player before a bot among equals; whoever has no badge is
 * left out (D56). A bot is known by its name, which its place of the room
 * keeps (D55).
 */
export function ranking(
  battles: readonly RoomBattleListing[],
  params: BadgeParams,
): Ranked[] {
  const ranked = new Map<number | string, Ranked>();
  for (const battle of [...battles].sort((a, b) => a.n - b.n)) {
    for (const badge of battle.summary.badges) {
      const score = badgeScore(badge, params);
      for (const who of earners(badge, battle.summary)) {
        const key = who.player ?? who.name;
        const row = ranked.get(key) ?? {
          player: who.player,
          name: who.name,
          total: 0,
          earned: [],
        };
        row.name = who.name;
        row.total += score;
        row.earned.push({ battle, badge, score });
        ranked.set(key, row);
      }
    }
  }
  const rows = [...ranked.values()];
  for (const row of rows) {
    row.earned.sort(
      (a, b) =>
        b.score - a.score ||
        b.battle.n - a.battle.n ||
        a.badge.tick - b.badge.tick,
    );
  }
  return rows.sort(
    (a, b) =>
      b.total - a.total ||
      b.earned[0]!.score - a.earned[0]!.score ||
      Number(a.player === null) - Number(b.player === null) ||
      a.name.localeCompare(b.name),
  );
}

export type Fall = { tick: number; victim: ParticipantSummary };

/**
 * Whom a participant felled, in order; with `alone`, only after the last of
 * their side's others had fallen, as a one against many counts.
 */
export function felledBy(
  summary: BattleSummary,
  participant: number,
  alone: boolean,
): Fall[] {
  const of = (id: number) =>
    summary.participants.find((p) => p.participant === id);
  const side = of(participant)?.side;
  const mates = new Set(
    summary.participants
      .filter((p) => p.side === side && p.participant !== participant)
      .map((p) => p.participant),
  );
  const falls: Fall[] = [];
  for (const m of summary.moments) {
    if (m.kind !== "kill" || m.target === undefined) continue;
    const victim = of(m.target);
    if (
      m.participant === participant &&
      victim !== undefined &&
      victim.side !== side &&
      (!alone || mates.size === 0)
    ) {
      falls.push({ tick: m.tick, victim });
    }
    mates.delete(m.target);
  }
  return falls;
}

/** What earns a badge, in a sentence. */
export function badgeRule(badge: Badge, params: BadgeParams): string {
  switch (badge.kind) {
    case "multiKill":
      return `Um jogador derruba ${params.multiKill} ou mais numa batalha.`;
    case "oneAgainstMany":
      return `Derrubou ${params.oneAgainstManyKills} ou mais inimigos sendo o último vivo do seu lado, vencendo ou não.`;
    case "loneWinner":
      return `Venceu como o último do lado, com ${params.loneWinnerHpPermille / 10}% do HP ou menos.`;
    case "duelistCombo":
      return "Um triângulo aparou, ripostou, deu o passo sombrio e matou pelas costas, nessa ordem.";
    case "flawless":
      return "O lado venceu sem perder ninguém.";
  }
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
    // P's D34: the open room's battles with nobody playing.
    ...(botsOnly(summary) ? ["só bots"] : []),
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
