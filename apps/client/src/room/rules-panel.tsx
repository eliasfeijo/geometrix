// The admin's rules panel (M2 combat mode spec D20; plan section 7.3, notes 6
// and 7). A value that differs from the room's start is in the accent color.

import { REACTIONS, type BattleParams } from "@geometrix/battle";
import type { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";
import { DNA_GLYPHS } from "../battle/labels.ts";
import {
  KIT_SWITCH_LABELS,
  KIT_SWITCH_NEEDS,
  KIT_SWITCHES,
  ROOT_CHOICES,
  WINDUP_CHOICES,
  WINDUP_DNAS,
} from "../lab/kit-switches.ts";
import { REACTION_LABELS } from "../lab/labels.ts";
import { useRoom, useRoomView } from "./context.ts";
import {
  choicesWith,
  COUNTDOWN_CHOICES,
  IDLE_CHOICES,
  paramsFile,
  paramsFileName,
  switchBlocked,
  switchesOf,
  withCountdown,
  withIdle,
  withReaction,
  withRoot,
  withSwitch,
  withWindup,
} from "./rules.ts";
import { roomRejectText } from "./texts.ts";

const changed = (differs: boolean) => (differs ? "room-changed" : undefined);

export function RulesPanel(props: { onControls(): void }) {
  const { code, control, store } = useRoom();
  const { view, info } = useRoomView()!;
  const { params } = view;
  const start = info.defaultParams;
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const send = async (next: BattleParams | Record<string, unknown>) => {
    const refused = await control.refusal({
      type: "setParams",
      params: next as Record<string, unknown>,
    });
    setError(refused);
    return refused === null;
  };
  const importFile = async (chosen: File) => {
    const read = paramsFile(await chosen.text());
    if (read === null) {
      setError(roomRejectText("invalidParams"));
      return;
    }
    if (await send(read)) store.imported.value = chosen.name;
  };
  const exportFile = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(params, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = paramsFileName(code);
    link.click();
    URL.revokeObjectURL(url);
  };
  const on = switchesOf(params);
  const was = switchesOf(start);
  return (
    <section class="panel room-rules">
      <div class="room-next-head">
        <h2>Regras da próxima batalha</h2>
        <button onClick={props.onControls}>Controles</button>
      </div>
      <h3>Kits</h3>
      {KIT_SWITCHES.map((key) => {
        const blocked = switchBlocked(params, start, key);
        const need = KIT_SWITCH_NEEDS[key];
        return (
          <label key={key} class="check" title={blocked ?? undefined}>
            <input
              type="checkbox"
              checked={on[key]}
              disabled={blocked !== null}
              onChange={(e) =>
                void send(
                  withSwitch(params, start, key, e.currentTarget.checked),
                )
              }
            />
            <span class={changed(on[key] !== was[key])}>
              {KIT_SWITCH_LABELS[key]}
            </span>
            {need !== undefined && (
              <span class="muted">(pede {KIT_SWITCH_LABELS[need]})</span>
            )}
          </label>
        );
      })}
      <div class="room-rule">
        <span>Preparação</span>
        <span class="room-buttons">
          {WINDUP_DNAS.map((dna) => (
            <label key={dna}>
              {DNA_GLYPHS[dna]}{" "}
              <Choice
                value={params.dna[dna].windupMs}
                start={start.dna[dna].windupMs}
                choices={WINDUP_CHOICES}
                text={(ms) => (ms === 0 ? "nenhum" : `${ms} ms`)}
                onPick={(ms) => void send(withWindup(params, dna, ms))}
              />
            </label>
          ))}
        </span>
      </div>
      <Rule label="Raiz do passo sombrio">
        <Choice
          value={params.kits.shadowStep.rootMs}
          start={start.kits.shadowStep.rootMs}
          choices={ROOT_CHOICES}
          text={(ms) => (ms === 0 ? "nenhuma" : `${ms} ms`)}
          onPick={(ms) => void send(withRoot(params, ms))}
        />
      </Rule>
      <Rule label="Contagem inicial">
        <Choice
          value={params.start.countdownMs}
          start={start.start.countdownMs}
          choices={COUNTDOWN_CHOICES}
          text={(ms) => `${ms / 1000} s`}
          onPick={(ms) => void send(withCountdown(params, ms))}
        />
      </Rule>
      <Rule label="Inatividade (empate)">
        <Choice
          value={params.inactivity.timeoutMs}
          start={start.inactivity.timeoutMs}
          choices={IDLE_CHOICES}
          text={(ms) => `${ms / 1000} s`}
          onPick={(ms) => void send(withIdle(params, ms))}
        />
      </Rule>
      <h3>Reação da IA (ms)</h3>
      {REACTIONS.map((r) => (
        <Rule key={r} label={REACTION_LABELS[r]}>
          <input
            type="number"
            min={50}
            step={50}
            aria-label={`Reação da IA ${REACTION_LABELS[r]}, em ms`}
            class={changed(params.ai[r].decisionMs !== start.ai[r].decisionMs)}
            value={params.ai[r].decisionMs}
            onChange={(e) => {
              const input = e.currentTarget;
              void send(withReaction(params, r, Number(input.value))).then(
                (taken) => {
                  // A refused value goes back to the room's.
                  if (!taken) input.value = String(params.ai[r].decisionMs);
                },
              );
            }}
          />
        </Rule>
      ))}
      <div class="room-buttons">
        <button onClick={() => file.current?.click()}>Importar</button>
        <button onClick={exportFile}>Exportar</button>
        <span class="muted">params</span>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const chosen = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (chosen !== undefined) void importFile(chosen);
          }}
        />
      </div>
      {store.imported.value !== null && (
        <p class="muted">importado: {store.imported.value}</p>
      )}
      {error !== null && <p class="error">{error}</p>}
    </section>
  );
}

function Rule(props: { label: string; children: ComponentChildren }) {
  return (
    <label class="room-rule">
      <span>{props.label}</span>
      {props.children}
    </label>
  );
}

function Choice(props: {
  value: number;
  start: number;
  choices: readonly number[];
  text(value: number): string;
  onPick(value: number): void;
}) {
  return (
    <select
      class={changed(props.value !== props.start)}
      value={String(props.value)}
      onChange={(e) => props.onPick(Number(e.currentTarget.value))}
    >
      {choicesWith(props.choices, props.value).map((v) => (
        <option key={v} value={String(v)}>
          {props.text(v)}
        </option>
      ))}
    </select>
  );
}
