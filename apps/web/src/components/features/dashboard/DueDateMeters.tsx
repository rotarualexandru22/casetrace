import type { SlaRow } from "@casetrace/shared";
import Link from "next/link";
import { PRIORITY_LABELS } from "@/components/features/cases/labels";
import { pastDueHref } from "./labels";

// One meter per priority: open cases in blue on a band track, the past-due share of them in scarlet.
export function DueDateMeters({ rows }: { rows: SlaRow[] }) {
  const max = Math.max(1, ...rows.map((row) => row.open));
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => {
        const onTime = row.open - row.openPastDue;
        return (
          <li key={row.priority} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{PRIORITY_LABELS[row.priority]}</span>
              <span className="text-xs text-ink-secondary tabular-nums">
                {row.open} open
                {row.openPastDue > 0 && (
                  <>
                    {" · "}
                    <Link
                      href={pastDueHref(row.priority)}
                      className="font-semibold text-red underline"
                    >
                      {row.openPastDue} past due
                    </Link>
                  </>
                )}
                {" · "}
                {row.closedLate} of {row.closed} closed late
              </span>
            </div>
            <div
              role="img"
              aria-label={`${PRIORITY_LABELS[row.priority]}: ${row.open} open, ${row.openPastDue} past due`}
              className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-band"
            >
              <span
                className="rounded-full bg-blue"
                style={{ width: `${(onTime / max) * 100}%` }}
              />
              <span
                className="rounded-full bg-red"
                style={{ width: `${(row.openPastDue / max) * 100}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
