"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ToastRegion } from "./ToastProvider";

// A native modal dialog: the browser traps focus, handles Escape and restores focus.
export function Modal({
  labelledBy,
  onClose,
  dismissible = true,
  className = "",
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  // False for a blocking wait: no Escape, no backdrop click, and it reopens if the browser closes it.
  dismissible?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const unmounting = useRef(false);

  // Closing before the element leaves the page lets the browser return focus where it was.
  useLayoutEffect(() => {
    const dialog = ref.current;
    // React's development double mount runs the cleanup once before the dialog stays.
    unmounting.current = false;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      unmounting.current = true;
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      // Chrome may force-close a dialog on a repeated Escape; a blocking one opens again.
      onClose={() => {
        const dialog = ref.current;
        if (dismissible || unmounting.current || !dialog?.isConnected || dialog.open) return;
        dialog.showModal();
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => {
        if (dismissible && event.target === ref.current) onClose();
      }}
      className={`rounded-md border border-rule-hair bg-paper p-0 text-ink shadow-float focus-visible:outline-none ${className}`}
    >
      {children}
      <ToastRegion />
    </dialog>
  );
}
