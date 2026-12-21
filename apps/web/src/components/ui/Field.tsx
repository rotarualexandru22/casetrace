import type { ReactNode } from "react";

// Focus turns the control's own border cobalt (a 2px line) instead of adding an outline around it;
// an invalid control stays scarlet while focused, so the problem is never hidden.
export const controlFocusClasses =
  "focus-visible:border-accent focus-visible:shadow-[inset_0_0_0_1px_var(--accent)] focus-visible:outline-none aria-[invalid=true]:focus-visible:border-red aria-[invalid=true]:focus-visible:shadow-[inset_0_0_0_1px_var(--red)]";

// One 32px line: equal line height for inputs and selects, nudged 2px down because Overpass sits high.
export const singleLineClasses = "h-8 pt-0.5 leading-5";

export const controlClasses = `w-full rounded-sm border border-rule-control bg-paper px-2.5 text-ink transition-[border-color,box-shadow] duration-150 hover:border-ink-secondary aria-[invalid=true]:border-red disabled:opacity-55 ${controlFocusClasses}`;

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
