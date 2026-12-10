import type { ReactNode } from "react";

export const controlClasses =
  "w-full rounded-sm border border-rule-control bg-paper px-2.5 text-ink transition-colors duration-150 hover:border-ink-secondary aria-[invalid=true]:border-red disabled:opacity-55";

export interface FieldProps {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  className?: string;
  children: ReactNode;
}

// A labelled control with its hint or error underneath; the control uses `${id}-note`.
export function Field({ id, label, error, hint, className = "", children }: FieldProps) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-xs font-semibold text-ink-secondary">
        {label}
      </label>
      {children}
      {(error || hint) && (
        <p id={`${id}-note`} className={`text-xs ${error ? "text-red" : "text-ink-secondary"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
