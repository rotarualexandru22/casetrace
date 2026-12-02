"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ToastRegion } from "./ToastProvider";

// A native modal dialog: the browser traps focus, handles Escape and restores focus.
export function Modal({
  labelledBy,
  onClose,
  className = "",
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  // Closing before the element leaves the page lets the browser return focus where it was.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={`rounded border border-rule-control bg-paper p-0 text-ink shadow-float ${className}`}
    >
      {children}
      <ToastRegion />
    </dialog>
  );
}
