import type { ReactNode } from "react";

// What to show when a list or document has nothing in it, and what to do next.
export function EmptyState({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-2 px-4 py-8">
      <p className="text-sm font-semibold">{title}</p>
      {children && <p className="max-w-[60ch] text-ink-secondary">{children}</p>}
      {action}
    </div>
  );
}
