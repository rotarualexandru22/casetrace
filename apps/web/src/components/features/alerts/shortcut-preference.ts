"use client";

import { useBrowserValue } from "@/hooks/use-client-value";

const KEY = "ct-single-keys";
const EVENT = "ct:single-keys";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

function write(enabled: boolean): void {
  try {
    localStorage.setItem(KEY, enabled ? "on" : "off");
  } catch {
    // Without storage the default stays on.
  }
  window.dispatchEvent(new Event(EVENT));
}

// Single-letter shortcuts can be switched off, for speech input and similar tools.
export function useSingleKeyShortcuts() {
  return [useBrowserValue(EVENT, read, true), write] as const;
}
