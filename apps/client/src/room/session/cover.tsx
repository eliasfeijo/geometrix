// A card's cover (M2 combat mode spec D34; plan section 7.6): the arena at
// the battle's decisive moment, replayed lazily; empty until it is ready.

import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { ReplayArena } from "./replay-arena.tsx";
import { sessionRecords, type Cover as CoverData } from "./records.ts";
import { coverError } from "./texts.ts";

export type CoverState = { cover: CoverData | null; error: string | null };

export function useCover(
  code: string,
  n: number,
  token: string | null,
  /** Fetched only once this holds (the card near the screen). */
  wanted = true,
): CoverState {
  const [state, setState] = useState<CoverState>({ cover: null, error: null });
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    sessionRecords.cover(code, n, token).then(
      (cover) => {
        if (live) setState({ cover, error: null });
      },
      (e: unknown) => {
        if (live) setState({ cover: null, error: coverError(e) });
      },
    );
    return () => {
      live = false;
    };
  }, [code, n, token, wanted]);
  return state;
}

export function Cover({
  cover,
  error,
  children,
}: CoverState & {
  /** Drawn over the still cover: the preview. */
  children?: ComponentChildren;
}) {
  return (
    <span class="session-cover">
      {cover !== null ? (
        <ReplayArena
          arena={cover.arena}
          params={cover.params}
          screen={{
            previous: null,
            current: cover.view,
            at: 0,
            effects: NONE,
          }}
          glideMs={0}
        />
      ) : (
        <span class="muted">{error}</span>
      )}
      {children}
    </span>
  );
}

const NONE: [] = [];
