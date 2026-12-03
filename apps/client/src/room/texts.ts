// The room's texts (PT-BR) that its screens and requests share.

import type { RoomHttpError, RoomRejectReason } from "@geometrix/protocol";
import { REJECT_TEXTS } from "../format.ts";

/**
 * Why the room refused something: the world's texts, but its own where the
 * world's talks about worlds and creeps.
 */
export function roomRejectText(
  reason: RoomRejectReason | "disconnected",
): string {
  if (reason === "inBattle") {
    return "Você está na batalha: não dá para treinar agora.";
  }
  if (reason === "unknownPlayer") return "Esse jogador não está na sala.";
  return REJECT_TEXTS[reason];
}

/** Why an /api/rooms… request failed. */
export function roomHttpText(code: string): string {
  const texts: Record<RoomHttpError | "network", string> = {
    network: "Servidor indisponível.",
    invalidRequest: "Dados inválidos.",
    unauthorized: "Sua entrada nesta sala não vale mais.",
    unknownRoom: "Sala não encontrada.",
    roomClosed: "Esta sala fechou.",
    unknownBattle: "Essa batalha não existe.",
    inBattle: "Você está numa batalha em andamento.",
    notAdmin: "Só o admin da sala pode fazer isso.",
  };
  return (
    (texts as Record<string, string>)[code] ?? `Erro do servidor (${code}).`
  );
}
