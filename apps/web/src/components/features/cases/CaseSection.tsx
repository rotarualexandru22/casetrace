"use client";

import { useId, type ReactNode } from "react";
import { useKeptFocus } from "@/hooks/use-kept-focus";

// A titled block of the case page, with optional controls beside the title.
export function CaseSection({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const ref = useKeptFocus<HTMLElement>();
  return (
    <section ref={ref} tabIndex={-1} aria-labelledby={id} className="flex flex-col gap-2 px-4 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-accent pb-1">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
