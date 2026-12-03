import type { BattleSummary } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import {
  backSeconds,
  bannerText,
  battleTitle,
  helpText,
  outcomeText,
  resultTitle,
  standingNames,
  trainingDnas,
  trainingTitle,
  whoText,
} from "../src/room/battle-texts.ts";
import { openedRoomScreen } from "../src/room/store.ts";
import { roomView, testBattle } from "./room-helpers.ts";

const screen = openedRoomScreen(testBattle().open(), 0);

const summary: BattleSummary = {
  arena: "duelo-1x1",
  winnerSide: null,
  ticks: 10,
  participants: [],
  rtt: [],
  badges: [],
  moments: [],
  coverTick: 9,
};

describe("the room's battle screen (plan 7.4)", () => {
  it("titles the battle and says who one plays", () => {
    expect(battleTitle(screen, "duelo 1x1")).toBe(
      "Batalha #1 · 1 × 1 · arena duelo 1x1",
    );
    expect(helpText({ name: "Lia", dna: "triangle" })).toBe(
      "Você joga com Lia (▲). H mostra os controles · P pausa para todos.",
    );
    expect(helpText(null)).toContain("Você assiste.");
  });

  it("names who plays each participant, away too (D22)", () => {
    const [human, bot] = screen.seats;
    const view = roomView();
    expect(whoText(human!, view, 1, false)).toBe("você");
    expect(whoText(human!, view, 2, false)).toBe("jogador");
    view.players[0]!.connected = false;
    expect(whoText(human!, view, 2, false)).toBe("desconect.");
    expect(whoText(bot!, view, 2, false)).toBe("IA difícil");
  });

  it("says who paused and the pause's state", () => {
    const hold = { state: "pausing" as const, endsAt: 2100, by: 2 };
    expect(bannerText(hold, "Davi", 100, 3000, true)).toBe(
      "Davi pausou · pausando em 2 s",
    );
    const paused = { ...hold, state: "paused" as const, endsAt: null };
    expect(bannerText(paused, "Davi", 100, 3000, true)).toBe(
      "PAUSA · Davi pausou · P retoma (contagem de 3 s)",
    );
    expect(bannerText(paused, "Davi", 100, 3000, false)).toBe(
      "PAUSA · Davi pausou",
    );
    const resuming = { ...hold, state: "resuming" as const };
    expect(bannerText(resuming, "Davi", 100, 3000, true)).toContain(
      "retomando em 2 s",
    );
  });

  it("calls an end with no winner a draw (D18)", () => {
    expect(resultTitle(summary)).toBe("Empate");
    expect(resultTitle({ ...summary, winnerSide: 1 })).toBe("Venceu o lado B");
    const idle = {
      ...summary,
      participants: [{ outcome: "escapedIdle" } as never],
    };
    expect(resultTitle(idle)).toBe("Empate · inatividade");
    expect(outcomeText("escapedIdle")).toBe("empate");
    expect(outcomeText("died")).toBe("morreu");
  });

  it("counts down back to the room", () => {
    expect(backSeconds(1000, 1000, 5000)).toBe(5);
    expect(backSeconds(1000, 4100, 5000)).toBe(2);
    expect(backSeconds(1000, 9000, 5000)).toBe(0);
  });

  it("restarts a training with the same DNAs", () => {
    const training = openedRoomScreen(testBattle().open(true), 0);
    const dnas = trainingDnas(training, null);
    expect(dnas).toEqual({ dna: "square", botDna: "circle" });
    expect(trainingTitle(dnas)).toBe(
      "Treino · ■ você × ● bot fácil · não conta no placar",
    );
  });
});

describe("the verdict over the arena (D40)", () => {
  const side = (side: number, name: string, outcome: string) =>
    ({ side, name, outcome }) as BattleSummary["participants"][number];

  it("names the winning side's creeps still up, and nobody in a draw", () => {
    const participants = [
      side(0, "Lia", "won"),
      side(0, "Rui", "died"),
      side(0, "Davi", "won"),
      side(1, "Bia", "died"),
    ];
    expect(standingNames({ ...summary, winnerSide: 0, participants })).toBe(
      "Lia · Davi de pé",
    );
    expect(standingNames({ ...summary, participants })).toBeNull();
  });
});
