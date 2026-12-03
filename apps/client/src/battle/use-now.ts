// A countdown's clock for the screens.

import { useEffect, useState } from "preact/hooks";

/** performance.now(), again every 200 ms while `ticking`. */
export function useNow(ticking: boolean): number {
  const [, setCount] = useState(0);
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setCount((n) => n + 1), 200);
    return () => window.clearInterval(timer);
  }, [ticking]);
  return performance.now();
}
