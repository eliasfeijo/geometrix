// The room's notices (refusals), as the world's.

import { useEffect } from "preact/hooks";
import { NOTICE_MS } from "../store.ts";
import { useRoom } from "./context.ts";

export function Notices() {
  const { store } = useRoom();
  const notices = store.notices.value;
  useEffect(() => {
    if (notices.length === 0) return;
    const oldest = Math.min(...notices.map((n) => n.at));
    const timer = window.setTimeout(
      () => {
        const now = performance.now();
        store.notices.value = store.notices.value.filter(
          (n) => now - n.at < NOTICE_MS,
        );
      },
      Math.max(0, oldest + NOTICE_MS - performance.now()),
    );
    return () => window.clearTimeout(timer);
  }, [notices]);
  return (
    <div class="notices" role="status">
      {notices.map((n) => (
        <div key={n.id} class="notice" onClick={() => store.dismiss(n.id)}>
          {n.text}
        </div>
      ))}
    </div>
  );
}
