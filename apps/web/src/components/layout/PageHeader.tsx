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
    <div className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-accent px-4 pt-4 pb-2">
      <div>
        <h1 className="font-serif text-xl font-semibold">{title}</h1>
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
