// The controls card (M2 combat mode spec D25, U-2; plan section 7.5): the
// keys and each DNA's kit, in the room and over the battle's arena. A DNA
// shows only the moves whose kit switch is on in the room's params.

import type { BattleParams, Dna } from "@geometrix/battle";
import { DNA_GLYPHS } from "../battle/labels.ts";

export type KeyRow = { keys: string; does: string };

export function keyRows(
  params: BattleParams,
  pauseCountdownMs: number,
): KeyRow[] {
  const rows: KeyRow[] = [
    { keys: "WASD ou setas", does: "andar" },
    { keys: "Shift + direção", does: "virar sem andar" },
    { keys: "Espaço (toque)", does: "ataque básico" },
    { keys: "Espaço (segurar)", does: "a habilidade do seu DNA" },
  ];
  const { dodge } = params.kits;
  if (dodge.enabled === 1) {
    rows.push({
      keys: "Dois toques numa direção",
      does: `esquiva: ${dodge.cells} casas, intocável`,
    });
  }
  rows.push(
    {
      keys: "P",
      does: `pausa para todos (contagem de ${pauseCountdownMs / 1000} s)`,
    },
    { keys: "H", does: "mostra ou esconde este cartão na batalha" },
  );
  return rows;
}

export type DnaRow = { dna: Dna | null; name: string; text: string };

export function dnaRows(params: BattleParams): DnaRow[] {
  const { kits, backstab } = params;
  const on = (key: { enabled: number }) => key.enabled === 1;
  const triangle: string[] = [];
  if (on(kits.guard)) {
    triangle.push(
      on(kits.strike)
        ? "Segure: guarda de frente; o golpe carregado do ■ a quebra."
        : "Segure: guarda de frente.",
    );
  }
  if (on(kits.parry)) {
    triangle.push(
      "Um toque quando o golpe vai chegar: apara (perfeito: perto do impacto).",
    );
    if (on(kits.riposte))
      triangle.push("Depois de aparar, outro toque: riposta.");
  }
  if (on(kits.shadowStep) && on(kits.dodge)) {
    triangle.push(
      "Depois de acertar, esquive para o alvo: passo sombrio, atrás dele; toque logo em seguida para golpear.",
    );
  }
  const rows: DnaRow[] = [];
  if (on(kits.strike)) {
    rows.push({
      dna: "square",
      name: "Quadrado",
      text: "Segure: o golpe carrega (mais dano, atordoa mais) e você corre mais. Trombar num inimigo correndo solta o golpe.",
    });
  }
  if (triangle.length > 0) {
    rows.push({ dna: "triangle", name: "Triângulo", text: triangle.join(" ") });
  }
  if (on(kits.fan)) {
    rows.push({
      dna: "circle",
      name: "Círculo",
      text: "Segure: o leque ganha alcance; solte: três tiros de uma vez.",
    });
  }
  if (backstab.enabled === 1) {
    const times = backstab.damagePermille / 1000;
    rows.push({
      dna: null,
      name: "Todos",
      text:
        times === 2
          ? "Pelas costas, o dano dobra."
          : `Pelas costas, o dano é ×${String(times).replace(".", ",")}.`,
    });
  }
  return rows;
}

export function ControlsCard(props: {
  params: BattleParams;
  pauseCountdownMs: number;
}) {
  return (
    <div class="room-controls">
      <h2>Controles</h2>
      <dl class="room-keys">
        {keyRows(props.params, props.pauseCountdownMs).map((row) => (
          <div key={row.keys}>
            <dt>{row.keys}</dt>
            <dd>{row.does}</dd>
          </div>
        ))}
      </dl>
      <dl class="room-dnas">
        {dnaRows(props.params).map((row) => (
          <div key={row.name}>
            <dt>
              {row.dna === null ? "" : `${DNA_GLYPHS[row.dna]} `}
              {row.name}
            </dt>
            <dd>{row.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
