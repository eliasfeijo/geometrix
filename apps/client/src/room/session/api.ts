// The session's HTTP routes as the screens call them (M2 combat mode plan
// section 6, P13): the room's battles, one battle's log and the admin's
// session file. They need only the room's code, so they answer after the room
// closed too (S-5); the token, when there is one, lets the server refuse a
// replay to a player seated in the running battle (D34).

import type {
  RoomBattleRecord,
  RoomBattlesResponse,
} from "@geometrix/protocol";
import { request } from "../../api.ts";

const room = (code: string) => `/api/rooms/${encodeURIComponent(code)}`;

const query = (token: string | null) =>
  token === null ? "" : `?token=${encodeURIComponent(token)}`;

export const roomBattles = (code: string) =>
  request<RoomBattlesResponse>(`${room(code)}/battles`);

export const roomBattle = (code: string, n: number, token: string | null) =>
  request<RoomBattleRecord>(`${room(code)}/battles/${n}${query(token)}`);

export const sessionFile = (code: string, token: string) =>
  request<unknown>(`${room(code)}/session${query(token)}`);
