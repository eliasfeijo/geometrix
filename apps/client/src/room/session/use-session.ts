// The room's battles as the session screens read them, fetched again when
// `refresh` changes (a battle ended).

import type { RoomBattlesResponse } from "@geometrix/protocol";
import { useEffect, useState } from "preact/hooks";
import { ApiError } from "../../api.ts";
import { roomHttpText } from "../texts.ts";
import { roomBattles } from "./api.ts";

export type SessionData = {
  data: RoomBattlesResponse | null;
  /** Why the last fetch failed, as shown; null when it did not. */
  error: string | null;
};

export function useSessionData(
  code: string,
  refresh: number | string | null,
): SessionData {
  const [state, setState] = useState<SessionData>({ data: null, error: null });
  useEffect(() => {
    let live = true;
    roomBattles(code).then(
      (data) => {
        if (live) setState({ data, error: null });
      },
      (e: unknown) => {
        const reason = e instanceof ApiError ? e.code : "http";
        if (live) setState((s) => ({ ...s, error: roomHttpText(reason) }));
      },
    );
    return () => {
      live = false;
    };
  }, [code, refresh]);
  return state;
}
