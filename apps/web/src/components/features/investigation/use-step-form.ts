"use client";

import { useEffect, useState } from "react";

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

// The text of one step. It follows the saved copy until the analyst types, and never silently
// replaces typed text when the saved copy changes elsewhere.
export function useStepForm<T extends Record<string, string>>(
  saved: T,
  onDirty: (dirty: boolean) => void,
) {
  const [base, setBase] = useState(saved);
  const [values, setValues] = useState(saved);

  // Adopted during render: nothing was typed, or what was typed is now saved.
  if (!same(base, saved) && (same(values, base) || same(values, saved))) {
    setBase(saved);
    setValues(saved);
  }

  const dirty = !same(values, saved);
  const stale = !same(base, saved) && dirty;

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
    values,
    dirty,
    stale,
    set: (patch: Partial<T>) => setValues({ ...values, ...patch }),
    replace: setValues,
    reload: () => {
      setBase(saved);
      setValues(saved);
    },
  };
}
