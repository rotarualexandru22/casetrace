import type { ReactNode } from "react";
import { barPercent } from "./labels";

// A figure with a thin bar after it, scaled to the schedule's largest figure. The figure carries
// the value; the bar only shows proportion, so screen readers skip it.
export function BarFigure({
  value,
  max,
  children,
}: {
  value: number;
  max: number;
  children: ReactNode;
}) {
  const width = barPercent(value, max);
  return (
    <div className="flex items-center gap-2">
      <span className="w-10 shrink-0 text-right">{children}</span>
      <span aria-hidden="true" className="block h-2 min-w-16 flex-1">
        {/* Square at the baseline, rounded at the data end; a system colour in forced-colours mode. */}
        {width > 0 && (
          <span
            className="block h-full rounded-r-full bg-accent forced-colors:bg-[CanvasText]"
            style={{ width: `${width}%` }}
          />
        )}
      </span>
    </div>
  );
}
