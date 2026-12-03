// The room's HTTP routes as the client calls them (M2 combat mode plan
// section 6, P9). Errors come back as {error} (api.ts).

import type {
  CreateRoomRequest,
  CreateRoomResponse,
  JoinRoomRequest,
  JoinRoomResponse,
  RoomAnswersRequest,
  RoomQuestionsResponse,
  RoomsResponse,
} from "@geometrix/protocol";
import { request } from "../api.ts";

const room = (code: string) => `/api/rooms/${encodeURIComponent(code)}`;

export const listRooms = () => request<RoomsResponse>("/api/rooms");

export const createRoom = (body: CreateRoomRequest) =>
  request<CreateRoomResponse>("/api/rooms", body);

export const joinRoom = (code: string, body: JoinRoomRequest) =>
  request<JoinRoomResponse>(`${room(code)}/players`, body);

export const roomQuestions = (code: string) =>
  request<RoomQuestionsResponse>(`${room(code)}/questions`);

export const sendAnswers = (
  code: string,
  token: string,
  body: RoomAnswersRequest,
) =>
  request<unknown>(
    `${room(code)}/answers?token=${encodeURIComponent(token)}`,
    body,
  );
