import { roomAnswersRequest } from "@geometrix/protocol";
import { describe, expect, it } from "vitest";
import { answersFor, sentText } from "../src/room/answers.ts";

describe("the questionnaire (D28)", () => {
  it("sends one answer per question, blank where nothing was typed", () => {
    const answers = answersFor(["a?", "b?", "c?"], ["sim", undefined!]);
    expect(answers).toEqual(["sim", "", ""]);
    expect(roomAnswersRequest.safeParse({ answers }).success).toBe(true);
  });

  it("says when it was sent", () => {
    expect(sentText(new Date(2026, 11, 3, 22, 4))).toBe(
      "enviado às 22:04 · enviar de novo substitui",
    );
  });
});
