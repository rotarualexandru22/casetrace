import type { ReactNode } from "react";

// What to show when a list or document has nothing in it, and what to do next.
export function EmptyState({
  title,
  action,
  children,
  className = "px-6 py-8",
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
  // Spacing; a page-level list uses the default, a titled section passes its own.
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-start gap-2 ${className}`}>
      <p className="text-sm font-semibold">{title}</p>
      {children && <p className="max-w-[60ch] text-ink-secondary">{children}</p>}
      {action}
    </div>
  );
}
