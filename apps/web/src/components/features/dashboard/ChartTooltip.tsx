import type { ReactNode } from "react";

export interface TooltipRow {
  key: string;
  label: string;
  value: ReactNode;
  // The series swatch beside the label; text itself stays in ink.
  swatch?: string;
}

// The hover card every chart shares: a title and aligned rows, floating above the plot.
export function ChartTooltip({ title, rows }: { title: ReactNode; rows: TooltipRow[] }) {
  return (
    <div className="min-w-40 rounded-md border border-rule-hair bg-paper px-3 py-2 text-xs text-ink shadow-float">
      <p className="mb-1 font-bold">{title}</p>
      <dl className="flex flex-col gap-0.5">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center justify-between gap-4">
            <dt className="flex items-center gap-1.5 text-ink-secondary">
              {row.swatch && (
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ background: row.swatch }}
                />
              )}
              {row.label}
            </dt>
            <dd className="font-semibold tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
