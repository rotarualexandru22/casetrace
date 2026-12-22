"use client";

import { useEffect, useState } from "react";

// The value as it was once it stopped changing for `delay` milliseconds, so typing sends one request.
export function useDebounced<T>(value: T, delay = 200): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
