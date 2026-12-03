import type { BattleSummary, ParticipantSummary } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import { dnaRows, keyRows } from "../src/room/controls-card.tsx";
import {
  badgeText,
  lastBattleText,
  modeText,
  nextState,
  rttBand,
  rttText,
  sortedScore,
  standingText,
} from "../src/room/format.ts";
import { PARAMS, roomView } from "./room-helpers.ts";

const participant = (
  id: number,
  side: number,
  name: string,
): ParticipantSummary => ({
  participant: id,
  side,
  name,
  dna: "square",
  player: null,
  outcome: "won",
  hp: 1,
  maxHp: 1,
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
});

describe("the room screen's texts (plan 7.2)", () => {
  it("says where the next battle stands", () => {
    expect(nextState(roomView())).toBe("falta 1 jogador");
    expect(nextState(roomView({ startIssue: null }))).toBe("pronta");
    expect(nextState(roomView({ phase: "result" }))).toBe("em andamento");
    expect(nextState(roomView({ startIssue: "arenaDoesNotFit" }))).toBe(
      "a arena não cabe",
    );
  });

  it("says where one stands", () => {
    const view = roomView();
    const [elias, lia] = view.players;
    expect(standingText(view, elias!)).toBe(
      "Você está no lado A da próxima batalha. Troque o DNA até o início.",
    );
    expect(standingText(view, lia!)).toBe("Você assiste à próxima batalha.");
    expect(standingText(view, { ...lia!, mode: "play" })).toBe(
      "Esperando um lugar livre.",
    );
  });

  it("shows each player's mode and RTT with its color", () => {
    const view = roomView({ training: [2] });
    const lia = view.players[1]!;
    expect(modeText(view, lia)).toBe("treinando");
    expect(modeText(view, { ...lia, connected: false })).toBe("desconectado");
    const at = (rttMs: number) => rttBand({ ...lia, rttMs });
    expect([at(79), at(80), at(150), at(151)]).toEqual([
      "good",
      "fair",
      "fair",
      "bad",
    ]);
    expect(rttText({ ...lia, connected: false, rttMs: 20 })).toBe("—");
  });

  it("sorts the score by wins, then kills", () => {
    const row = (player: number, wins: number, kills: number) => ({
      player,
      battles: 4,
      wins,
      kills,
      deaths: 0,
    });
    expect(
      sortedScore([row(1, 1, 9), row(2, 3, 0), row(3, 1, 10)]).map(
        (r) => r.player,
      ),
    ).toEqual([2, 3, 1]);
  });

  it("names the last battle and its badges", () => {
    const summary: BattleSummary = {
      arena: "3x3",
      winnerSide: 0,
      ticks: 2040,
      participants: [participant(1, 0, "Elias"), participant(2, 1, "Lia")],
      rtt: [],
      badges: [],
      moments: [],
      coverTick: 0,
    };
    expect(lastBattleText(7, summary, 20)).toBe(
      "#7 · 1 × 1 · venceu o lado A · 1:42",
    );
    expect(
      badgeText(
        { kind: "multiKill", participant: 1, tick: 1, count: 3 },
        summary,
      ),
    ).toBe("triple kill (Elias)");
    expect(badgeText({ kind: "flawless", side: 1, tick: 1 }, summary)).toBe(
      "sem baixas (lado B)",
    );
    expect(lastBattleText(8, { ...summary, winnerSide: null }, 20)).toContain(
      "empate",
    );
  });
});

describe("the controls card (plan 7.5)", () => {
  it("shows the pause's countdown from the room", () => {
    expect(keyRows(PARAMS, 3000).find((r) => r.keys === "P")?.does).toBe(
      "pausa para todos (contagem de 3 s)",
    );
  });

  it("shows a move only while its kit is on", () => {
    const kits = PARAMS.kits;
    const text = (patch: Partial<typeof kits>, backstab = 1) =>
      dnaRows({
        ...PARAMS,
        kits: { ...kits, ...patch },
        backstab: { ...PARAMS.backstab, enabled: backstab },
      });
    const triangle = (rows: ReturnType<typeof text>) =>
      rows.find((r) => r.dna === "triangle")?.text ?? "";
    expect(triangle(text({}))).toContain("riposta");
    const noParry = triangle(text({ parry: { ...kits.parry, enabled: 0 } }));
    expect(noParry).not.toContain("apara");
    expect(noParry).not.toContain("riposta");
    expect(
      triangle(text({ shadowStep: { ...kits.shadowStep, enabled: 0 } })),
    ).not.toContain("passo sombrio");
    expect(text({}, 0).map((r) => r.name)).not.toContain("Todos");
    expect(
      text({ fan: { ...kits.fan, enabled: 0 } }).map((r) => r.dna),
    ).not.toContain("circle");
    expect(
      keyRows(
        { ...PARAMS, kits: { ...kits, dodge: { ...kits.dodge, enabled: 0 } } },
        3000,
      ).map((r) => r.keys),
    ).not.toContain("Dois toques numa direção");
  });
});
