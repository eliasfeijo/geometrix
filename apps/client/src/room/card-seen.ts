// Whether this browser has seen the controls card (M2 combat mode spec D42):
// it opens by itself on the first visit to a room, until it is closed.

import type { KeyValueStore } from "../session.ts";

const KEY = "geometrix:controls-seen";

type CardStore = Pick<KeyValueStore, "getItem" | "setItem">;

// Storage can throw (private windows, blocked site data): the card then shows
// on every visit.
export function cardSeen(storage: CardStore): boolean {
  try {
    return storage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function saveCardSeen(storage: CardStore): void {
  try {
    storage.setItem(KEY, "1");
  } catch {
    // Seen until the tab closes: the screen remembers that itself.
  }
}
