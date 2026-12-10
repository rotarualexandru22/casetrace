import { useId, type ReactNode } from "react";

// A numbered schedule of the dashboard, with a caption saying what is counted.
export function DashboardSection({
  number,
  title,
  caption,
  children,
}: {
  number: number;
  title: string;
  caption: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 px-4 pt-6">
      <h2 id={id} className="border-b-2 border-accent pb-1 text-sm font-semibold">
        {number}. {title}
      </h2>
      <p className="max-w-[70ch] text-xs text-ink-secondary">{caption}</p>
      {children}
    </section>
  );
}
