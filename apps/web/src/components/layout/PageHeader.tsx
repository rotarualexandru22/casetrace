import type { ReactNode } from "react";

// The title block of a page: heading, one line of context and page-level actions.
export function PageHeader({
  title,
  context,
  actions,
}: {
  title: string;
  context?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-rule-hair px-6 pt-5 pb-3">
      <div className="flex flex-col gap-0.5">
        <h1 className="text-title font-extrabold tracking-[-0.015em] text-balance">{title}</h1>
        {context && (
          <p className="text-ink-secondary" aria-live="polite">
            {context}
          </p>
        )}
      </div>
      {actions}
    </div>
  );
}
