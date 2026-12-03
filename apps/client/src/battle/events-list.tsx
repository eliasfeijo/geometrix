// The events of the battle as a plain list (spec D19, L-8): no narrated
// chronicle, only who did what and when, newest first.

import type { BattleEvent, ParticipantRef } from "@geometrix/battle";
import { LAB_SIDES, type SideStyle } from "./arena-view.tsx";
import { DNA_GLYPHS } from "./labels.ts";

/**
 * One event as a line of text, or null for the ones the list leaves out.
 * `you` is the participant this page plays, when someone else may play the
 * others (the world client); the lab plays every human one.
 */
export function eventText(
  event: BattleEvent,
  sides: SideStyle = LAB_SIDES,
  you?: number | null,
): string | null {
  const who = (p: ParticipantRef) =>
    `${p.name} (${sides.tag(p.side)} ${DNA_GLYPHS[p.dna]})`;
  switch (event.type) {
    case "attacked":
    case "windup":
    case "missed":
      return null;
    case "strike":
      return `${who(event.participant)} golpeia carregado (${Math.floor(event.chargePermille / 10)}%)`;
    case "charge":
      return `${who(event.participant)} investe`;
    case "chargeEnded":
      return event.reason === "bump"
        ? `${who(event.participant)} esbarra e perde a investida`
        : `${who(event.participant)} encerra a investida`;
    case "collision":
      return `${who(event.participant)} investe em ${who(event.target)}`;
    case "guard":
      return event.up
        ? `${who(event.participant)} levanta a guarda`
        : `${who(event.participant)} baixa a guarda`;
    case "blocked":
      return `${who(event.participant)} bloqueia ${who(event.from)}`;
    case "guardBroken":
      return `${who(event.by)} quebra a guarda de ${who(event.participant)}`;
    case "parried":
      return `${who(event.participant)} apara ${who(event.from)}`;
    case "perfectParry":
      return `${who(event.participant)} apara ${who(event.from)}: perfeito!`;
    case "riposte":
      return event.kind === "melee"
        ? `${who(event.participant)} contra-ataca`
        : `${who(event.participant)} devolve o tiro`;
    case "captured":
      return `${who(event.participant)} segura o tiro de ${who(event.from)}`;
    case "parryBurned":
      return `${who(event.participant)} aperta cedo demais para aparar`;
    case "reflected":
      return `${who(event.participant)} reflete o tiro de ${who(event.from)}`;
    case "fan":
      return `${who(event.participant)} dispara o leque`;
    case "dodge":
      return `${who(event.participant)} esquiva`;
    case "shadowStep":
      return `${who(event.participant)} passa às costas de ${who(event.target)}`;
    case "windupCancelled":
      if (event.reason === "death") return null;
      return event.reason === "stun"
        ? `${who(event.participant)} perde o golpe, atordoado`
        : `${who(event.participant)} cancela o golpe`;
    case "stunned":
      return `${who(event.target)} fica atordoado`;
    case "hit":
      return `${who(event.by)} acerta ${who(event.target)}${event.backstab === true ? " pelas costas" : ""}: −${event.damage} (${event.hp})`;
    case "died":
      return event.by === null
        ? `${who(event.participant)} morre`
        : `${who(event.participant)} morre, por ${who(event.by)}`;
    case "dropped":
      return `${who(event.participant)} larga a bolsa`;
    case "picked":
      return `${who(event.participant)} cata ${event.carry.materia + event.carry.cristal}`;
    case "joined":
      return `${who(event.participant)} entra na arena`;
    case "escaped":
      return event.reason === "edge"
        ? `${who(event.participant)} foge pela borda`
        : `${who(event.participant)} foge por inatividade`;
    case "controlChanged":
      if (event.controller !== "human") {
        return `${who(event.participant)} volta aos gambits`;
      }
      return you === undefined || you === event.participant.id
        ? `você domina ${who(event.participant)}`
        : `um jogador domina ${who(event.participant)}`;
    case "ended":
      return event.winnerSide === null
        ? (sides.noWinner ?? "fim: ninguém vence")
        : `fim: ${sides.wins(event.winnerSide)}`;
  }
}

export type EventLine = { key: string; seconds: number; text: string };

/** The lines of some events, newest first, with the time of each. */
export function eventLines(
  events: readonly BattleEvent[],
  ticksPerSecond: number,
  sides: SideStyle = LAB_SIDES,
  you?: number | null,
): EventLine[] {
  const lines: EventLine[] = [];
  for (const event of events) {
    const text = eventText(event, sides, you);
    if (text === null) continue;
    lines.push({
      key: `${event.tick}.${event.index}`,
      seconds: (event.tick + 1) / ticksPerSecond,
      text,
    });
  }
  return lines.reverse();
}

export function EventsList({ lines }: { lines: EventLine[] }) {
  return (
    <section class="battle-panel">
      <h2>Eventos</h2>
      {lines.length === 0 ? (
        <p class="battle-hint">Nada ainda.</p>
      ) : (
        <ol class="battle-events">
          {lines.map((line) => (
            <li key={line.key}>
              <span class="battle-time">{line.seconds.toFixed(1)} s</span>
              {line.text}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
