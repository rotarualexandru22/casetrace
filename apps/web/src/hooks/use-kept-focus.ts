import { useEffect, useRef } from "react";

// Keeps keyboard focus in a region when an action removes or disables the control that had it.
// Attach the ref to an element with tabIndex -1.
export function useKeptFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const held = useRef(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const hold = () => {
      held.current = true;
    };
    // Focus or a click elsewhere means the user has moved on.
    const release = (event: Event) => {
      if (!element.contains(event.target as Node)) held.current = false;
    };
    element.addEventListener("focusin", hold);
    document.addEventListener("focusin", release);
    document.addEventListener("pointerdown", release);
    return () => {
      element.removeEventListener("focusin", hold);
      document.removeEventListener("focusin", release);
      document.removeEventListener("pointerdown", release);
    };
  }, []);

  // Runs after every render, since any of them may have removed the focused control.
  useEffect(() => {
    const element = ref.current;
    const active = document.activeElement;
    if (!element || !held.current) return;
    if (active === document.body || (element.contains(active) && active?.matches(":disabled"))) {
      element.focus({ preventScroll: true });
    }
  });

  return ref;
}
