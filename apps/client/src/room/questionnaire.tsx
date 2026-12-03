// The end-of-session questionnaire (M2 combat mode spec D28, U-2; plan section
// 7.5, note 13): a text area per question of the server's file.

import { useEffect, useState } from "preact/hooks";
import { ApiError } from "../api.ts";
import { answersFor, sentText } from "./answers.ts";
import { roomQuestions, sendAnswers } from "./api.ts";
import { useRoom } from "./context.ts";
import { Modal } from "./modal.tsx";
import { roomHttpText } from "./texts.ts";

const errorText = (e: unknown) =>
  roomHttpText(e instanceof ApiError ? e.code : "http");

export function QuestionnaireDialog({ onClose }: { onClose(): void }) {
  const { code, token, store } = useRoom();
  const [questions, setQuestions] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kept = store.questionnaire.value;

  useEffect(() => {
    roomQuestions(code).then(
      (r) => setQuestions(r.questions),
      (e) => setError(errorText(e)),
    );
  }, []);

  const type = (index: number, text: string) => {
    const answers = answersFor(questions!, store.questionnaire.value.answers);
    answers[index] = text;
    store.questionnaire.value = { ...store.questionnaire.value, answers };
  };

  const submit = async (event: Event) => {
    event.preventDefault();
    if (questions === null) return;
    setBusy(true);
    setError(null);
    const answers = answersFor(questions, store.questionnaire.value.answers);
    try {
      await sendAnswers(code, token, { answers });
      store.questionnaire.value = { answers, sentAt: new Date() };
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };

  return (
    <Modal title="Questionário do fim da sessão" onClose={onClose}>
      <form class="room-dialog" onSubmit={(e) => void submit(e)}>
        {questions === null && error === null && (
          <p class="muted">Carregando…</p>
        )}
        {questions?.map((question, i) => (
          <label key={i} class="room-question">
            <span>
              {i + 1}. {question}
            </span>
            <textarea
              rows={2}
              maxLength={4000}
              value={kept.answers[i] ?? ""}
              onInput={(e) => type(i, e.currentTarget.value)}
            />
          </label>
        ))}
        <div class="room-buttons">
          <button class="primary" disabled={busy || questions === null}>
            Enviar
          </button>
          {kept.sentAt !== null && (
            <span class="muted">{sentText(kept.sentAt)}</span>
          )}
        </div>
        {error !== null && <p class="error">{error}</p>}
      </form>
    </Modal>
  );
}
