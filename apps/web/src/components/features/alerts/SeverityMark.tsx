import type { AlertSummary } from "@casetrace/shared";
import { SEVERITY_LABELS } from "@/components/features/rules/labels";

const LEVEL = { low: 1, medium: 2, high: 3 } as const;
const HEIGHTS = ["h-1.5", "h-2.5", "h-3.5"] as const;

// A rule's severity as three rising bars, filled up to its level, with the word for screen readers.
export function SeverityMark({ severity }: { severity: AlertSummary["rule"]["severity"] }) {
  const label = `${SEVERITY_LABELS[severity]} severity`;
  return (
    <span className="inline-flex items-end gap-0.5" title={label}>
      {HEIGHTS.map((height, index) => (
        <span
          key={height}
          aria-hidden="true"
          className={`w-1 rounded-full ${height} ${
            index < LEVEL[severity] ? "bg-ink" : "bg-rule-control/35"
          }`}
        />
      ))}
      <span className="sr-only">{label}</span>
    </span>
  );
}
