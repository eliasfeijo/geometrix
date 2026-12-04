// The room's texts (PT-BR) that its screens and requests share.

import type {
  RoomSummary,
  RoomHttpError,
  RoomRejectReason,
} from "@geometrix/protocol";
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
    slugTaken: "Já existe uma sala com esse endereço. Escolha outro.",
    invalidSlug:
      "Endereço inválido: use letras, números e hifens (e não 12 caracteres como um código).",
    unauthorized: "Sua entrada nesta sala não vale mais.",
    unknownRoom: "Sala não encontrada.",
    roomClosed: "Esta sala fechou.",
    unknownBattle: "Essa batalha não existe.",
    inBattle: "Você está numa batalha em andamento.",
    notAdmin: "Só o admin da sala pode fazer isso.",
    openMode: "Este servidor só tem a sala aberta.",
    roomFull: "A sala está cheia. Tente mais tarde.",
    tooManyJoins: "Muitas entradas seguidas daqui. Espere um minuto.",
    removed: "Você foi removido desta sala.",
  };
  return (
    (texts as Record<string, string>)[code] ?? `Erro do servidor (${code}).`
  );
}

/** "admin Elias · 3 jogadores · 7 batalhas" (D53). */
export function roomCounts(room: RoomSummary): string {
  const players =
    room.players === 1 ? "1 jogador" : `${room.players} jogadores`;
  const battles = room.battles === 1 ? "1 batalha" : `${room.battles} batalhas`;
  return `admin ${room.admin} · ${players} · ${battles}`;
}

const day = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/** "aberta · 2 conectados", or "encerrada em 03/12, 14:05". */
export function roomState(room: RoomSummary): string {
  if (room.closedAt !== null) return `encerrada em ${day(room.closedAt)}`;
  const here =
    room.connected === 1 ? "1 conectado" : `${room.connected} conectados`;
  return `aberta · ${here}`;
}
