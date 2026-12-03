// The questionnaire's answers as the page keeps them (M2 combat mode spec
// D28; plan section 7.5, note 13): what was typed stays for editing, and a
// new send replaces what the room has.

export type Questionnaire = {
  /** One per question, in order. */
  answers: string[];
  /** The time of the last send, or null before one. */
  sentAt: Date | null;
};

export const EMPTY_QUESTIONNAIRE: Questionnaire = { answers: [], sentAt: null };

/** One answer per question: what was typed, blank where nothing was. */
export function answersFor(
  questions: readonly string[],
  typed: readonly string[],
): string[] {
  return questions.map((_, i) => typed[i] ?? "");
}

/** "enviado às 22:41 · enviar de novo substitui". */
export function sentText(sentAt: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `enviado às ${two(sentAt.getHours())}:${two(sentAt.getMinutes())} · enviar de novo substitui`;
}
