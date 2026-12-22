import { useId, type ReactNode } from "react";

// A titled dashboard panel: what is counted under the title, an optional legend or switch beside it.
export function DashboardPanel({
  title,
  caption,
  aside,
  className = "",
  children,
}: {
  title: string;
  caption?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={`flex min-w-0 flex-col gap-4 rounded-md border border-rule-hair bg-paper px-6 pt-5 pb-6 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={id} className="text-sm font-bold">
            {title}
          </h2>
          {caption && <p className="max-w-[62ch] text-xs text-ink-secondary">{caption}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
