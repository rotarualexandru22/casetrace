"use client";

import { useEffect, useState } from "react";

// True once something has been pending longer than the delay, e.g. while the free server wakes.
export function useSlow(pending: boolean, delayMs = 3000): boolean {
  const [elapsed, setElapsed] = useState(false);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setElapsed(true), delayMs);
    return () => {
      clearTimeout(timer);
      setElapsed(false);
    };
  }, [pending, delayMs]);

  return pending && elapsed;
}
