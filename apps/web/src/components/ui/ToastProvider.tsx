"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { CloseIcon } from "./icons";

type Tone = "success" | "error";
// A place the message points to, such as the case an alert was opened as.
interface ToastLink {
  href: string;
  label: string;
}

interface Toast {
  id: number;
  tone: Tone;
  message: string;
  link?: ToastLink | undefined;
}

type Notify = (message: string, tone?: Tone, link?: ToastLink) => void;

interface Regions {
  toasts: Toast[];
  dismiss: (id: number) => void;
  // Regions inside open modals, newest last.
  stack: string[];
  register: (id: string) => () => void;
}

const NotifyContext = createContext<Notify>(() => {});
const RegionContext = createContext<Regions>({
  toasts: [],
  dismiss: () => {},
  stack: [],
  register: () => () => {},
});
const VISIBLE_MS = 6000;

export const useToast = () => useContext(NotifyContext);

function ToastList({ shown }: { shown: boolean }) {
  const { toasts, dismiss } = useContext(RegionContext);
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col gap-2"
    >
      {shown &&
        toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-center gap-3 rounded-md border bg-paper py-1.5 pr-1.5 pl-3 shadow-float ${
              toast.tone === "error" ? "border-red text-red" : "border-accent text-ink"
            }`}
          >
            <span>{toast.message}</span>
            {toast.link && (
              <Link
                href={toast.link.href}
                onClick={() => dismiss(toast.id)}
                className="font-semibold whitespace-nowrap underline"
              >
                {toast.link.label}
              </Link>
            )}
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
  );
}

// Placed inside a modal: the page behind it is inert, so messages have to appear within.
export function ToastRegion() {
  const id = useId();
  const { stack, register } = useContext(RegionContext);
  useEffect(() => register(id), [id, register]);
  return <ToastList shown={stack.at(-1) === id} />;
}

// Short confirmations in a live region, so screen readers hear them too.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [stack, setStack] = useState<string[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const register = useCallback((id: string) => {
    setStack((list) => [...list, id]);
    return () => setStack((list) => list.filter((item) => item !== id));
  }, []);

  const notify = useCallback<Notify>(
    (message, tone = "success", link) => {
      const id = Date.now() + Math.random();
      setToasts((list) => [...list.slice(-2), { id, tone, message, link }]);
      // Errors stay until dismissed.
      if (tone === "success") setTimeout(() => dismiss(id), VISIBLE_MS);
    },
    [dismiss],
  );

  const regions = useMemo(
    () => ({ toasts, dismiss, stack, register }),
    [toasts, dismiss, stack, register],
  );

  return (
    <NotifyContext.Provider value={notify}>
      <RegionContext.Provider value={regions}>
        {children}
        <ToastList shown={stack.length === 0} />
      </RegionContext.Provider>
    </NotifyContext.Provider>
  );
}
