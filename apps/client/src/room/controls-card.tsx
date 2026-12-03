// The controls card (M2 combat mode spec D25, D41, U-2; plan section 7.5): the
// keys drawn as keys, the player's own DNA first and large, one move per line,
// and the other DNAs in one line each; with no DNA (a spectator), the three
// alike. A DNA shows only the moves whose kit switch is on in the room's
// params. The same content in the room's column and, large, over the room and
// the battle (CardOverlay).

import { DNAS, type BattleParams, type Dna } from "@geometrix/battle";
import { useEffect, useRef } from "preact/hooks";
import { isFormField } from "../battle/use-battle-keys.ts";
import { DNA_GLYPHS } from "../battle/labels.ts";
import { DNA_LABELS } from "../lab/labels.ts";

export type KeyRow = {
  /** The keys, each drawn as one. */
  caps: string[];
  /** Said after them: "toque", "+ direção". */
  hint?: string;
  does: string;
};

export function keyRows(
  params: BattleParams,
  pauseCountdownMs: number,
): KeyRow[] {
  const rows: KeyRow[] = [
    { caps: ["W", "A", "S", "D"], hint: "ou setas", does: "andar" },
    { caps: ["Shift"], hint: "+ direção", does: "virar sem andar" },
    { caps: ["Espaço"], hint: "toque", does: "ataque" },
    { caps: ["Espaço"], hint: "segurar", does: "a habilidade do seu DNA" },
  ];
  const { dodge } = params.kits;
  if (dodge.enabled === 1) {
    rows.push({
      caps: ["→", "→"],
      hint: "2 toques",
      does: `esquiva: ${dodge.cells} casas, intocável`,
    });
  }
  rows.push(
    {
      caps: ["P"],
      does: `pausa para todos (contagem de ${pauseCountdownMs / 1000} s)`,
    },
    { caps: ["H"], does: "mostra ou esconde este cartão" },
  );
  return rows;
}

export type Move = { how: string; does: string };

/** A DNA's own moves, one per line. */
export function dnaMoves(params: BattleParams, dna: Dna): Move[] {
  const { kits } = params;
  const on = (key: { enabled: number }) => key.enabled === 1;
  const moves: Move[] = [];
  if (dna === "square" && on(kits.strike)) {
    moves.push(
      {
        how: "Segurar Espaço",
        does: "o golpe carrega (mais dano, atordoa mais) e você corre mais",
      },
      { how: "Trombar correndo", does: "a trombada no inimigo solta o golpe" },
    );
  }
  if (dna === "triangle") {
    if (on(kits.guard)) {
      moves.push({
        how: "Segurar Espaço",
        does: on(kits.strike)
          ? "guarda de frente; o golpe carregado do ■ a quebra"
          : "guarda de frente",
      });
    }
    if (on(kits.parry)) {
      moves.push({
        how: "Toque na hora",
        does: "apara o golpe que vem (perfeito: perto do impacto)",
      });
      if (on(kits.riposte)) {
        moves.push({ how: "Toque depois de aparar", does: "riposta" });
      }
    }
    if (on(kits.shadowStep) && on(kits.dodge)) {
      moves.push({
        how: "Acertou + esquiva no alvo",
        does: "passo sombrio, para trás dele; toque logo em seguida para golpear",
      });
    }
  }
  if (dna === "circle" && on(kits.fan)) {
    moves.push({
      how: "Segurar Espaço",
      does: "o leque ganha alcance; solte: três tiros de uma vez",
    });
  }
  return moves;
}

/** A DNA in one line, among the others, or null with no move of its own. */
export function dnaShort(params: BattleParams, dna: Dna): string | null {
  const { kits } = params;
  const on = (key: { enabled: number }) => key.enabled === 1;
  if (dna === "square")
    return on(kits.strike) ? "segura: golpe carregado" : null;
  if (dna === "circle") return on(kits.fan) ? "segura: leque" : null;
  if (on(kits.guard)) return "segura: guarda";
  return on(kits.parry) ? "toque na hora: apara" : null;
}

/** What a blow from behind does, or null with the switch off. */
export function backstabText(params: BattleParams): string | null {
  const { backstab } = params;
  if (backstab.enabled !== 1) return null;
  const times = backstab.damagePermille / 1000;
  return times === 2
    ? "o dano dobra"
    : `o dano é ×${String(times).replace(".", ",")}`;
}

const dnaTitle = (dna: Dna) => `${DNA_GLYPHS[dna]} ${DNA_LABELS[dna]}`;

export type CardProps = {
  params: BattleParams;
  pauseCountdownMs: number;
  /** The reader's DNA, or null for a spectator. */
  dna: Dna | null;
};

export function ControlsCard({ params, pauseCountdownMs, dna }: CardProps) {
  const backstab = backstabText(params);
  const moves = (of: Dna) => (
    <dl class="howto-moves">
      {dnaMoves(params, of).map((m) => (
        <div key={m.how}>
          <dt>{m.how}</dt>
          <dd>{m.does}</dd>
        </div>
      ))}
      {of === dna && backstab !== null && (
        <div>
          <dt>Pelas costas</dt>
          <dd>{backstab}</dd>
        </div>
      )}
    </dl>
  );
  const others = DNAS.filter((d) => d !== dna).flatMap((d) => {
    const short = dnaShort(params, d);
    return short === null ? [] : [`${DNA_GLYPHS[d]} ${short}`];
  });
  return (
    <div class="howto">
      <h2>Como jogar</h2>
      <ul class="howto-keys">
        {keyRows(params, pauseCountdownMs).map((row) => (
          <li key={row.does}>
            <span class="howto-caps">
              {row.caps.map((cap, i) => (
                <kbd key={i}>{cap}</kbd>
              ))}
              {row.hint !== undefined && <small>{row.hint}</small>}
            </span>
            <span>{row.does}</span>
          </li>
        ))}
      </ul>
      {dna === null ? (
        <>
          {DNAS.filter((d) => dnaMoves(params, d).length > 0).map((d) => (
            <section key={d} class="howto-dna">
              <h3>{dnaTitle(d)}</h3>
              {moves(d)}
            </section>
          ))}
          {backstab !== null && (
            <p class="howto-others">Todos, pelas costas: {backstab}.</p>
          )}
        </>
      ) : (
        <>
          <section class="howto-dna howto-own">
            <h3>Você é {dnaTitle(dna)}</h3>
            {moves(dna)}
          </section>
          {others.length > 0 && (
            <p class="howto-others">Os outros: {others.join(" · ")}</p>
          )}
        </>
      )}
    </div>
  );
}

/**
 * The large card in the middle of the screen (D41, D42), with the button that
 * closes it. `dim` darkens what is behind. A `modal` one (the room's) keeps
 * the clicks and closes on H and Esc too; over a battle, the page behind stays
 * in reach and the battle screen has its own H.
 */
export function CardOverlay(
  props: CardProps & { dim: boolean; modal: boolean; onClose(): void },
) {
  const close = useRef(props.onClose);
  close.current = props.onClose;
  useEffect(() => {
    if (!props.modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyH" && e.code !== "Escape") return;
      if (e.repeat || isFormField(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.modal]);
  const classes = [
    "howto-back",
    props.dim ? "howto-dim" : "",
    props.modal ? "" : "howto-pass",
  ];
  return (
    <div class={classes.join(" ").trim()}>
      <div class="panel howto-large" role="dialog" aria-label="Como jogar">
        <ControlsCard
          params={props.params}
          pauseCountdownMs={props.pauseCountdownMs}
          dna={props.dna}
        />
        {/* The keyboard stays the battle's: no focus on the button. */}
        <button
          type="button"
          class="primary howto-done"
          onMouseDown={(e) => e.preventDefault()}
          onClick={props.onClose}
        >
          Entendi, vamos jogar <kbd>H</kbd>
        </button>
      </div>
    </div>
  );
}
