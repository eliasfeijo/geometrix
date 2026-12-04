// The session as a feed on a phone (M2 friends' playtest spec D28): with no
// hover, the cards come one per screen and the one on screen plays its
// preview by itself. The desktop's hover preview does not change.

import type { RefObject } from "preact";
import { useEffect, useState } from "preact/hooks";

/** A screen with no hover: a phone or a tablet (session.css has the same). */
export const FEED_MEDIA = "(hover: none)";

/** How much of a card must be on screen for its preview to play. */
const VISIBLE = 0.6;

/** Whether the page is a feed: a screen with no hover. */
export function useFeed(): boolean {
  const [feed, setFeed] = useState(
    () => window.matchMedia?.(FEED_MEDIA).matches ?? false,
  );
  useEffect(() => {
    const query = window.matchMedia?.(FEED_MEDIA);
    if (query === undefined) return;
    const changed = () => setFeed(query.matches);
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  }, []);
  return feed;
}

/**
 * Whether the element has come within a screen of the visible part, for
 * good: a card's cover is fetched and replayed only then, since an open room
 * playing bots' battles all day (P's D31) leaves hundreds of cards.
 */
export function useNear(ref: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(() => !("IntersectionObserver" in window));
  useEffect(() => {
    const element = ref.current;
    if (near || element === null) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting !== true) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);
  return near;
}

/** Whether most of the element is on screen, while `watching`. */
export function useOnScreen(
  ref: RefObject<Element | null>,
  watching: boolean,
): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!watching || element === null || !("IntersectionObserver" in window)) {
      setOn(false);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setOn(entry !== undefined && entry.isIntersecting),
      { threshold: VISIBLE },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [watching]);
  return on;
}
