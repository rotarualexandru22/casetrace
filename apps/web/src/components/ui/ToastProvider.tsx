"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CloseIcon } from "./icons";

type Tone = "success" | "error";
interface Toast {
  id: number;
  tone: Tone;
  message: string;
}

const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {});
const VISIBLE_MS = 6000;

export const useToast = () => useContext(ToastContext);

// Short confirmations in a live region, so screen readers hear them too.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: Tone = "success") => {
      const id = Date.now() + Math.random();
      setToasts((list) => [...list.slice(-2), { id, tone, message }]);
      // Errors stay until dismissed.
      if (tone === "success") setTimeout(() => dismiss(id), VISIBLE_MS);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-center gap-3 rounded-sm border bg-paper py-1.5 pr-1.5 pl-3 shadow-float ${
              toast.tone === "error" ? "border-red text-red" : "border-accent text-ink"
            }`}
          >
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss message"
              className="grid size-6 place-items-center rounded-sm hover:bg-band"
            >
              <CloseIcon />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
