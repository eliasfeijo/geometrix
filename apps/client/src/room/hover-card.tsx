// A card of details over whatever the pointer or the focus is on (D48, D49).
// It is placed against the window, so a scrolling box does not clip it; none of
// its ancestors may be transformed.

import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";

const WIDTH_PX = 280;
const GAP_PX = 6;
const EDGE_PX = 8;

type Place = { left: number; top?: number; bottom?: number };

/** Under its anchor in the window's upper half, over it in the lower. */
function placeBy(anchor: Element): Place {
  const box = anchor.getBoundingClientRect();
  const wanted = box.left + box.width / 2 - WIDTH_PX / 2;
  const left = Math.max(
    EDGE_PX,
    Math.min(wanted, window.innerWidth - WIDTH_PX - EDGE_PX),
  );
  return box.top > window.innerHeight / 2
    ? { left, bottom: window.innerHeight - box.top + GAP_PX }
    : { left, top: box.bottom + GAP_PX };
}

export function HoverCard(props: {
  class?: string;
  style?: Record<string, string>;
  card(): ComponentChildren;
  /** One element, the one the card stands by. */
  children: ComponentChildren;
}) {
  const [place, setPlace] = useState<Place | null>(null);
  const show = (e: Event) => {
    const anchor = (e.currentTarget as Element).firstElementChild;
    if (anchor !== null) setPlace(placeBy(anchor));
  };
  const hide = () => setPlace(null);
  return (
    <span
      class={props.class}
      style={props.style}
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocusIn={show}
      onFocusOut={hide}
    >
      {props.children}
      {place !== null && (
        <div
          class="hover-card"
          role="tooltip"
          style={{
            width: `${WIDTH_PX}px`,
            left: `${place.left}px`,
            top: place.top === undefined ? "auto" : `${place.top}px`,
            bottom: place.bottom === undefined ? "auto" : `${place.bottom}px`,
          }}
        >
          {props.card()}
        </div>
      )}
    </span>
  );
}
