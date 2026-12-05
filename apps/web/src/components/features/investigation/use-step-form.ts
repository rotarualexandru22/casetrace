"use client";

import { useEffect, useState } from "react";
import { isDirty, isStale, reconcile, type StepState } from "./step-state";

// The text of one step. It never silently replaces typed text, or saves over a newer copy.
export function useStepForm<T extends Record<string, string>>(
  saved: T,
  onDirty: (dirty: boolean) => void,
) {
  const [state, setState] = useState<StepState<T>>({ base: saved, values: saved, sent: null });

  // Adopted during render, so the screen never shows a copy that is about to be replaced.
  const current = reconcile(state, saved);
  if (current !== state) setState(current);

  const dirty = isDirty(current, saved);

  // The section needs to know about unsaved text before it lets the case go to QA.
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  // Closing or reloading the tab with unsaved text asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return {
    values: current.values,
    dirty,
    stale: isStale(current, saved),
    set: (patch: Partial<T>) => setState({ ...current, values: { ...current.values, ...patch } }),
    sending: (values: T) => setState({ ...current, values, sent: values }),
    reload: () => setState({ base: saved, values: saved, sent: null }),
    // The analyst has seen the notice and chooses to save over the newer copy.
    keep: () => setState({ ...current, base: saved }),
  };
}
