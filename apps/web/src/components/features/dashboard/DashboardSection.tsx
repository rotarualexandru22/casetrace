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
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-2.5 rounded-md border border-rule-hair bg-paper px-6 pt-5 pb-5"
    >
      <h2
        id={id}
        className="relative flex items-center gap-2 border-b border-rule-hair pb-1.5 text-sm font-bold"
      >
        <span
          aria-hidden="true"
          className="grid size-5 place-items-center rounded-full bg-band text-xs text-ink-secondary"
        >
          {number}
        </span>
        <span className="sr-only">{number}. </span>
        {title}
      </h2>
      <p className="max-w-[70ch] text-xs text-ink-secondary">{caption}</p>
      {children}
    </section>
  );
}
