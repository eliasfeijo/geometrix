// geo room report (M2 friends' playtest D11): a small session's battles,
// players, RTT and answers add up, and the command writes room.md.

import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Dna } from "@geometrix/battle";
import {
  SESSION_FORMAT,
  type ParticipantSummary,
  type RoomBattleRecord,
  type RoomSessionFile,
} from "@geometrix/protocol";
import { afterAll, describe, expect, test } from "vitest";
import { run, type Output } from "../src/main.ts";
import { renderRoomReport, roomReport } from "../src/room-report.ts";

const scratch = mkdtempSync(join(tmpdir(), "geo-room-report-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const ZERO = {
  hits: 0,
  dealt: 0,
  taken: 0,
  kills: 0,
  deaths: 0,
  dodges: 0,
  strikes: 0,
  charges: 0,
  guards: 0,
  fans: 0,
  parries: 0,
  perfectParries: 0,
  ripostes: 0,
  shadowSteps: 0,
  backstabs: 0,
};

function participant(
  participant: number,
  side: number,
  dna: Dna,
  player: number | null,
  over: Partial<ParticipantSummary> = {},
): ParticipantSummary {
  return {
    ...ZERO,
    participant,
    side,
    dna,
    player,
    name: player === null ? `bot ${participant}` : `p${player}`,
    outcome: "died",
    hp: 0,
    maxHp: 100,
    ...over,
  };
}

/** A battle at 20 ticks a second; only what the report reads is filled. */
function battle(
  n: number,
  ticks: number,
  winnerSide: number | null,
  participants: ParticipantSummary[],
  rtt: [player: number, median: number, p95: number][],
): RoomBattleRecord {
  return {
    n,
    startedAt: `2026-12-05T21:0${n}:00.000Z`,
    summary: {
      arena: participants.length > 2 ? "3x3" : "duelo-1x1",
      winnerSide,
      ticks,
      participants,
      rtt: rtt.map(([player, medianMs, p95Ms]) => ({
        player,
        samples: 10,
        medianMs,
        p95Ms,
      })),
      badges: [],
      moments: [],
      coverTick: ticks,
    },
    log: { params: { tick: { ticksPerSecond: 20 } } },
  } as unknown as RoomBattleRecord;
}

/** Ana (1, the admin) and Bia (2) play; Caio (3) only watches. */
const SESSION: RoomSessionFile = {
  format: SESSION_FORMAT,
  protocol: 13,
  room: {
    code: "playtest-1",
    title: "Playtest 1",
    createdAt: "2026-12-05T21:00:00.000Z",
    closedAt: "2026-12-05T23:00:00.000Z",
    players: [
      { id: 1, name: "Ana" },
      { id: 2, name: "Bia" },
      { id: 3, name: "Caio" },
    ],
    score: [],
  },
  battles: [
    battle(
      1,
      1300,
      0,
      [
        participant(0, 0, "triangle", 1, {
          kills: 1,
          dealt: 100,
          parries: 3,
          perfectParries: 1,
          ripostes: 2,
          shadowSteps: 1,
          backstabs: 1,
          outcome: "won",
        }),
        participant(1, 1, "triangle", 2, { deaths: 1, taken: 100 }),
      ],
      [
        [1, 40, 90],
        [2, 120, 160],
      ],
    ),
    battle(
      2,
      2400,
      null,
      [
        participant(0, 0, "square", 1, { strikes: 4, charges: 2 }),
        participant(1, 0, "circle", 2, { fans: 5, dodges: 2 }),
        participant(2, 0, "triangle", null),
        participant(3, 1, "square", null),
        participant(4, 1, "circle", null),
        participant(5, 1, "triangle", null),
      ],
      // Bia's socket gave no RTT in this battle.
      [[1, 50, 110]],
    ),
    // The open room's bots' battle (D34): apart from everything above.
    battle(
      3,
      600,
      1,
      [
        participant(0, 0, "triangle", null, { deaths: 1 }),
        participant(1, 0, "square", null),
        participant(2, 1, "circle", null, { kills: 1 }),
      ],
      [],
    ),
  ],
  answers: [
    {
      player: 2,
      name: "Bia",
      at: "2026-12-05T22:55:00.000Z",
      answers: ["9, os duelos", "o parry | de novo\ne de novo"],
    },
  ],
};

const QUESTIONS = ["De 0 a 10?", "O melhor momento?", "Algo mais?"];

describe("roomReport", () => {
  const report = roomReport(SESSION, QUESTIONS);

  test("each battle: format, length, result, humans, bots", () => {
    expect(
      report.battles.map((b) => ({
        n: b.n,
        format: b.format,
        seconds: b.seconds,
        winner: b.winner,
        humans: b.humans.map((h) => h.player),
        bots: b.bots,
        allTriangles: b.allTriangles,
        noRtt: b.noRtt,
      })),
    ).toEqual([
      {
        n: 1,
        format: "1x1",
        seconds: 65,
        winner: 1,
        humans: [1, 2],
        bots: 0,
        allTriangles: true,
        noRtt: [],
      },
      {
        n: 2,
        format: "3x3",
        seconds: 120,
        winner: null,
        humans: [1, 2],
        bots: 4,
        allTriangles: false,
        noRtt: ["Bia"],
      },
    ]);
  });

  test("the bots' battles apart (D34)", () => {
    expect(report.battles.map((b) => b.n)).toEqual([1, 2]);
    expect(report.botBattles.map((b) => [b.n, b.bots, b.winner])).toEqual([
      [3, 3, 2],
    ]);
    const md = renderRoomReport(report);
    expect(md).toContain("- Bots' battles (no human in them");
    expect(md).toContain("their own): 1");
    expect(md).toContain("## Bots' battles");
    expect(md).toContain("| 3 | 21:03:00 | 2x1 | 3x3 | 0:30 | side 2 | 3 |");
    expect(md).not.toContain("| #3 |");
  });

  test("each player who played, the watcher apart", () => {
    const [ana, bia] = report.players;
    expect(report.players.map((p) => p.name)).toEqual(["Ana", "Bia"]);
    expect(report.others).toEqual(["Caio"]);
    expect(ana).toMatchObject({
      battles: 2,
      dnas: { square: 1, triangle: 1, circle: 0 },
      wins: 1,
      draws: 1,
      kills: 1,
      deaths: 0,
      dealt: 100,
      answered: false,
    });
    expect(ana!.moves).toMatchObject({
      parries: 3,
      perfectParries: 1,
      ripostes: 2,
      shadowSteps: 1,
      backstabs: 1,
      strikes: 4,
      charges: 2,
    });
    expect(bia).toMatchObject({ wins: 0, draws: 1, deaths: 1, answered: true });
    expect([...bia!.rtt.keys()]).toEqual([1]);
    expect([...ana!.rtt.values()].map((r) => r.p95Ms)).toEqual([90, 110]);
  });

  test("renders the readings, the RTT against D12's lines and the answers", () => {
    const md = renderRoomReport(report);
    expect(md).toContain('# Room "Playtest 1" (playtest-1)');
    expect(md).toContain("- Scored battles: 2");
    expect(md).toContain("- Fewest battles by a player: 2");
    expect(md).toContain(
      "- Battles with a human on each DNA: square 1, triangle 1, circle 1",
    );
    expect(md).toContain("- Battles all triangles: 1");
    expect(md).toContain("- Humans with no RTT in a battle: #2 Bia");
    expect(md).toContain("did not send it: Ana");
    expect(md).toContain(
      "| 1 | 21:01:00 | 1x1 | duelo-1x1 | 1:05 | side 1 | 0 | Ana (triangle, 1, won); Bia (triangle, 2, died) |",
    );
    expect(md).toContain("| 2 | 21:02:00 | 3x3 | 3x3 | 2:00 | draw | 4 |");
    // Ana: medians 40 and 50, p95s 90 (≤ 100) and 110 (101–150).
    expect(md).toContain("| Ana | 2 | 50 | 110 | 110 | 1 | 1 | 0 |");
    expect(md).toContain("| Bia | 1 | 120 | 160 | 160 | 0 | 0 | 1 |");
    expect(md).toContain("| Ana | 40 / 90 (10) | 50 / 110 (10) |");
    expect(md).toContain("| Bia | 120 / 160 (10) | — |");
    expect(md).toContain("### 1. De 0 a 10?\n\n- **Bia:** 9, os duelos");
    // A pipe or a line break would break the list's Markdown.
    expect(md).toContain("- **Bia:** o parry \\| de novo / e de novo");
    expect(md).toContain("### 3. Algo mais?\n\n- **Bia:** —");
  });
});

describe("geo room report", () => {
  function capture() {
    const lines: string[] = [];
    const errors: string[] = [];
    const out: Output = {
      log: (l) => lines.push(l),
      error: (l) => errors.push(l),
    };
    return { out, lines, errors };
  }

  const file = join(scratch, "session.json");
  writeFileSync(file, JSON.stringify(SESSION));
  const questions = join(scratch, "questions.txt");
  writeFileSync(questions, `${QUESTIONS.join("\n")}\n`);

  test("writes runs/<id>/room.md", () => {
    const { out, lines } = capture();
    const args = ["room", "report", file, "--questions", questions];
    expect(run([...args, "--out", scratch, "--id", "r1"], out)).toBe(0);
    expect(lines[0]).toContain(
      "room playtest-1, 2 battles, 2 players, 1 answers",
    );
    const md = readFileSync(join(scratch, "r1", "room.md"), "utf8");
    expect(md).toContain("### 2. O melhor momento?");
    // The same id twice is refused, not overwritten.
    expect(run([...args, "--out", scratch, "--id", "r1"], capture().out)).toBe(
      2,
    );
  });

  test("the default questions are the game's", () => {
    const { out } = capture();
    expect(
      run(["room", "report", file, "--out", scratch, "--id", "r2"], out),
    ).toBe(0);
    expect(existsSync(join(scratch, "r2", "room.md"))).toBe(true);
  });

  test.each([
    [["room", "report"]],
    [["room", "report", file, file]],
    [["room", "nothing"]],
  ])("refuses %j", (args) => {
    expect(run(args, capture().out)).toBe(2);
  });

  test("refuses a file that is not a room's session", () => {
    const lab = join(scratch, "lab.json");
    writeFileSync(lab, JSON.stringify({ battleVersion: 1 }));
    const { out, errors } = capture();
    expect(run(["room", "report", lab, "--out", scratch], out)).toBe(2);
    expect(errors[0]).toContain("not a room session file");
  });
});
