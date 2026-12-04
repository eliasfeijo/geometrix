// The questionnaire's questions (M2 combat mode spec D28): the server serves
// them, and `geo room report` (M2 friends' playtest D11) prints the answers
// under them.

import { readFileSync } from "node:fs";

/**
 * The questionnaire's questions, one per non-blank line of the file (D28),
 * read each time, so they can be written while the server runs; none when
 * there is no file.
 */
export function readQuestions(file: string): string[] {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}
