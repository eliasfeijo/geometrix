// geo room report (M2 friends' playtest D11): a combat room's downloaded
// session as tables, for the checkpoint's decisions: each battle (format,
// arena, length, result, the humans), each player (battles, DNAs, wins,
// kills, deaths, the kit and duelist moves, the RTT of every battle against
// D12's lines) and the questionnaire's answers by question. Players go by
// the names they typed: the report lives in runs/, which git ignores; P's
// record in the repository renames them J1…Jn (D10). The open room's bots'
// battles (P's D34) are counted apart, out of every table of the humans.

import { DNAS, type Dna } from "@geometrix/battle";
import {
  botsOnly,
  type Counters,
  type ParticipantSummary,
  type RoomBattleRecord,
  type RoomSessionFile,
  type RttSummary,
} from "@geometrix/protocol";

export const ROOM_REPORT_FILE = "room.md";

/** D12's provisional lines for prediction: a battle's p95 RTT, ms. */
export const RTT_GOOD_MS = 100;
export const RTT_BAD_MS = 150;

const DNA_WORD: Record<Dna, string> = {
  square: "square",
  triangle: "triangle",
  circle: "circle",
};

/** The kit and duelist moves the summary counts, as the report names them. */
const MOVES: readonly (readonly [keyof Counters, string])[] = [
  ["dodges", "Dodges"],
  ["strikes", "Strikes"],
  ["charges", "Charges"],
  ["guards", "Guards"],
  ["fans", "Fans"],
  ["parries", "Parries"],
  ["perfectParries", "Perfect parries"],
  ["ripostes", "Ripostes"],
  ["shadowSteps", "Shadow steps"],
  ["backstabs", "Backstabs"],
];

export type BattleRow = {
  n: number;
  startedAt: string;
  /** Places per side, e.g. "3x3x3". */
  format: string;
  arena: string;
  seconds: number;
  /** From 1, or null for a draw. */
  winner: number | null;
  humans: ParticipantSummary[];
  bots: number;
  /** Every participant a triangle. */
  allTriangles: boolean;
  /** Humans who played with no RTT summary. */
  noRtt: string[];
};

export type PlayerRow = {
  id: number;
  name: string;
  battles: number;
  dnas: Record<Dna, number>;
  wins: number;
  draws: number;
  kills: number;
  deaths: number;
  dealt: number;
  taken: number;
  moves: Record<string, number>;
  /** Its RTT summary in each battle it played, by battle number. */
  rtt: Map<number, RttSummary>;
  answered: boolean;
};

export type RoomReport = {
  code: string;
  title: string | null;
  createdAt: string;
  closedAt: string | null;
  /** The battles with a human in them. */
  battles: BattleRow[];
  /** The bots' battles (P's D34), apart. */
  botBattles: BattleRow[];
  /** Players who played a scored battle, in id order. */
  players: PlayerRow[];
  /** Players who never played a scored battle. */
  others: string[];
  questions: readonly string[];
  answers: RoomSessionFile["answers"];
};

function formatOf(summary: RoomBattleRecord["summary"]): string {
  const sizes: number[] = [];
  for (const p of summary.participants) {
    sizes[p.side] = (sizes[p.side] ?? 0) + 1;
  }
  return Array.from(sizes, (n) => n ?? 0).join("x");
}

export function roomReport(
  session: RoomSessionFile,
  questions: readonly string[],
): RoomReport {
  const names = new Map(session.room.players.map((p) => [p.id, p.name]));
  const players = new Map<number, PlayerRow>();
  const answered = new Set(session.answers.map((a) => a.player));
  const row = (id: number): PlayerRow => {
    let player = players.get(id);
    if (player === undefined) {
      player = {
        id,
        name: names.get(id) ?? `#${id}`,
        battles: 0,
        dnas: { square: 0, triangle: 0, circle: 0 },
        wins: 0,
        draws: 0,
        kills: 0,
        deaths: 0,
        dealt: 0,
        taken: 0,
        moves: Object.fromEntries(MOVES.map(([key]) => [key, 0])),
        rtt: new Map(),
        answered: answered.has(id),
      };
      players.set(id, player);
    }
    return player;
  };

  const rows = session.battles.map(({ n, startedAt, summary, log }) => {
    const humans = summary.participants.filter((p) => p.player !== null);
    const rtt = new Map(summary.rtt.map((r) => [r.player, r]));
    for (const p of humans) {
      const player = row(p.player!);
      player.battles++;
      player.dnas[p.dna]++;
      if (summary.winnerSide === null) player.draws++;
      else if (summary.winnerSide === p.side) player.wins++;
      player.kills += p.kills;
      player.deaths += p.deaths;
      player.dealt += p.dealt;
      player.taken += p.taken;
      for (const [key] of MOVES) player.moves[key]! += p[key];
      const own = rtt.get(p.player!);
      if (own !== undefined) player.rtt.set(n, own);
    }
    return {
      n,
      startedAt,
      format: formatOf(summary),
      arena: summary.arena,
      seconds: summary.ticks / log.params.tick.ticksPerSecond,
      winner: summary.winnerSide === null ? null : summary.winnerSide + 1,
      humans,
      bots: summary.participants.length - humans.length,
      allTriangles: summary.participants.every((p) => p.dna === "triangle"),
      noRtt: humans
        .filter((p) => !rtt.has(p.player!))
        .map((p) => names.get(p.player!) ?? `#${p.player}`),
    };
  });

  return {
    code: session.room.code,
    title: session.room.title,
    createdAt: session.room.createdAt,
    closedAt: session.room.closedAt,
    battles: rows.filter((_, i) => !botsOnly(session.battles[i]!.summary)),
    botBattles: rows.filter((_, i) => botsOnly(session.battles[i]!.summary)),
    players: [...players.values()].sort((a, b) => a.id - b.id),
    others: session.room.players
      .filter((p) => !players.has(p.id))
      .map((p) => p.name),
    questions,
    answers: session.answers,
  };
}

/** The upper median of whole numbers (as the soak's readings). */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function clock(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** A cell of a Markdown table: no pipes or line breaks. */
function cell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " / ");
}

function table(head: readonly string[], rows: readonly string[][]): string[] {
  return [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...rows.map((r) => `| ${r.join(" | ")} |`),
  ];
}

export function renderRoomReport(report: RoomReport): string {
  const { battles, players } = report;
  const humanBattles = (dna: Dna) =>
    battles.filter((b) => b.humans.some((h) => h.dna === dna)).length;
  const fewest =
    players.length === 0 ? 0 : Math.min(...players.map((p) => p.battles));
  const silent = players.filter((p) => !p.answered).map((p) => p.name);
  const noRtt = battles.filter((b) => b.noRtt.length > 0);
  const nameOf = (h: ParticipantSummary) =>
    players.find((p) => p.id === h.player)?.name ?? `#${h.player}`;

  return [
    `# Room ${report.title === null ? report.code : `"${report.title}" (${report.code})`}`,
    "",
    `- Opened ${report.createdAt}, ` +
      (report.closedAt === null ? "still open" : `closed ${report.closedAt}`),
    `- ${battles.length} scored battles, ${players.length} players who ` +
      `played` +
      (report.others.length === 0
        ? ""
        : `; never in a scored battle: ${report.others.join(", ")}`),
    "- Trainings are not in the session file: who trained comes from the " +
      "owner's notes",
    `- Bots' battles (no human in them, apart from every table below but ` +
      `their own): ${report.botBattles.length}`,
    "",
    "## Spec section 7 readings",
    "",
    `- Scored battles: ${battles.length} (target 12 or more)`,
    `- Fewest battles by a player: ${fewest} (target 4 or more each)`,
    `- Battles with a human on each DNA: ` +
      DNAS.map((d) => `${DNA_WORD[d]} ${humanBattles(d)}`).join(", ") +
      " (target 3 or more each)",
    `- Battles all triangles: ${battles.filter((b) => b.allTriangles).length} ` +
      "(target 1 or more)",
    `- Humans with no RTT in a battle: ` +
      (noRtt.length === 0
        ? "none"
        : noRtt.map((b) => `#${b.n} ${b.noRtt.join(", ")}`).join("; ")),
    `- Questionnaire: ${report.answers.length} sent; players who played and ` +
      `did not send it: ${silent.length === 0 ? "none" : silent.join(", ")}`,
    "",
    "## Battles",
    "",
    "Sides numbered from 1. A human's line: name (DNA, side, its outcome).",
    "",
    ...table(
      ["#", "Started", "Format", "Arena", "Length", "Winner", "Bots", "Humans"],
      battles.map((b) => [
        String(b.n),
        b.startedAt.slice(11, 19),
        b.format,
        b.arena,
        clock(b.seconds),
        b.winner === null ? "draw" : `side ${b.winner}`,
        String(b.bots),
        b.humans
          .map(
            (h) =>
              `${cell(nameOf(h))} (${DNA_WORD[h.dna]}, ${h.side + 1}, ${h.outcome})`,
          )
          .join("; "),
      ]),
    ),
    "",
    ...botBattlesSection(report.botBattles),
    "## Players",
    "",
    ...table(
      [
        "Player",
        "Battles",
        ...DNAS.map((d) => DNA_WORD[d]),
        "Wins",
        "Draws",
        "Kills",
        "Deaths",
        "HP dealt",
        "HP taken",
      ],
      players.map((p) => [
        cell(p.name),
        String(p.battles),
        ...DNAS.map((d) => String(p.dnas[d])),
        String(p.wins),
        String(p.draws),
        String(p.kills),
        String(p.deaths),
        String(p.dealt),
        String(p.taken),
      ]),
    ),
    "",
    "### Kit and duelist moves",
    "",
    ...table(
      ["Player", ...MOVES.map(([, label]) => label)],
      players.map((p) => [
        cell(p.name),
        ...MOVES.map(([key]) => String(p.moves[key])),
      ]),
    ),
    "",
    "## RTT",
    "",
    `The server's pings while each battle ran (D26), whole ms, in the battles ` +
      `each player played (the session also keeps a watcher's). D12's ` +
      `provisional rule reads each battle's p95: up to ${RTT_GOOD_MS} ms, ` +
      `${RTT_GOOD_MS + 1}–${RTT_BAD_MS} ms, over ${RTT_BAD_MS} ms.`,
    "",
    ...table(
      [
        "Player",
        "Battles with RTT",
        "Median of medians",
        "p95 median",
        "p95 worst",
        `p95 ≤ ${RTT_GOOD_MS}`,
        `p95 ${RTT_GOOD_MS + 1}–${RTT_BAD_MS}`,
        `p95 > ${RTT_BAD_MS}`,
      ],
      players.map((p) => {
        const rtts = [...p.rtt.values()];
        const p95s = rtts.map((r) => r.p95Ms);
        return [
          cell(p.name),
          String(rtts.length),
          rtts.length === 0 ? "—" : String(median(rtts.map((r) => r.medianMs))),
          rtts.length === 0 ? "—" : String(median(p95s)),
          rtts.length === 0 ? "—" : String(Math.max(...p95s)),
          String(p95s.filter((v) => v <= RTT_GOOD_MS).length),
          String(p95s.filter((v) => v > RTT_GOOD_MS && v <= RTT_BAD_MS).length),
          String(p95s.filter((v) => v > RTT_BAD_MS).length),
        ];
      }),
    ),
    "",
    "### By battle (median / p95, samples)",
    "",
    ...table(
      ["Player", ...battles.map((b) => `#${b.n}`)],
      players.map((p) => [
        cell(p.name),
        ...battles.map((b) => {
          const r = p.rtt.get(b.n);
          return r === undefined
            ? "—"
            : `${r.medianMs} / ${r.p95Ms} (${r.samples})`;
        }),
      ]),
    ),
    "",
    "## Answers",
    "",
    ...answersByQuestion(report),
  ].join("\n");
}

/** The open room's bots' battles (P's D34): their own table, or nothing. */
function botBattlesSection(battles: readonly BattleRow[]): string[] {
  if (battles.length === 0) return [];
  return [
    "## Bots' battles",
    "",
    "Started by the open room while nobody played (D31); not in the readings " +
      "nor the players' tables.",
    "",
    ...table(
      ["#", "Started", "Format", "Arena", "Length", "Winner", "Bots"],
      battles.map((b) => [
        String(b.n),
        b.startedAt.slice(11, 19),
        b.format,
        b.arena,
        clock(b.seconds),
        b.winner === null ? "draw" : `side ${b.winner}`,
        String(b.bots),
      ]),
    ),
    "",
  ];
}

function answersByQuestion(report: RoomReport): string[] {
  if (report.answers.length === 0) return ["None sent.", ""];
  const count = Math.max(
    report.questions.length,
    ...report.answers.map((a) => a.answers.length),
  );
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    lines.push(
      `### ${i + 1}. ${report.questions[i] ?? "(no question text)"}`,
      "",
    );
    for (const a of report.answers) {
      const text = a.answers[i]?.trim() ?? "";
      lines.push(`- **${cell(a.name)}:** ${text === "" ? "—" : cell(text)}`);
    }
    lines.push("");
  }
  return lines;
}
