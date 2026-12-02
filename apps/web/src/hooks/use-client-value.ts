"use client";

import { useCallback, useSyncExternalStore } from "react";

// Whether a CSS media query matches; false during server rendering.
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

// A value kept outside React (storage, <html> attributes) that announces changes with an event.
export function useBrowserValue<T>(eventName: string, read: () => T, fallback: T): T {
  const subscribe = useCallback(
    (notify: () => void) => {
      window.addEventListener(eventName, notify);
      return () => window.removeEventListener(eventName, notify);
    },
    [eventName],
  );
  return useSyncExternalStore(subscribe, read, () => fallback);
}
