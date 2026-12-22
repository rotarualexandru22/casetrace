import type { Dashboard } from "@casetrace/shared";
import { CLOSE_REASON_LABELS } from "@/components/features/alerts/labels";
import { RETURN_REASON_LABELS } from "@/components/features/qa/labels";

interface Part {
  key: string;
  label: string;
  count: number;
  ink: string;
}

// One whole split into its parts: a tall segmented bar with shares inside, or a quiet line when nothing is decided.
function Split({ title, parts, empty }: { title: string; parts: Part[]; empty: string }) {
  const total = parts.reduce((sum, part) => sum + part.count, 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-xs font-semibold">{title}</h3>
        <span className="text-xs text-ink-secondary tabular-nums">{total} decided</span>
      </div>
      {total === 0 ? (
        <p className="flex h-7 items-center rounded-sm border border-dashed border-rule-hair px-3 text-xs text-ink-secondary">
          {empty}
        </p>
      ) : (
        <div
          role="img"
          aria-label={`${title}: ${parts.map((part) => `${part.label} ${part.count}`).join(", ")}`}
          className="flex h-7 gap-0.5"
        >
          {parts
            .filter((part) => part.count > 0)
            .map((part) => (
              <span
                key={part.key}
                title={`${part.label}: ${part.count}`}
                className="flex items-center rounded-sm px-2 text-xs font-bold text-paper"
                style={{ background: part.ink, flexGrow: part.count }}
              >
                {Math.round((part.count / total) * 100)}%
              </span>
            ))}
        </div>
      )}
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-ink-secondary">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{ background: part.ink }}
            />
            {part.label} <span className="font-semibold text-ink tabular-nums">{part.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Why alerts were cleared, ranked: one hue, a name, a bar and a figure per reason.
function ReasonMeters({ rows }: { rows: Dashboard["dispositions"]["alertCloseReasons"] }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const max = Math.max(1, ...rows.map((row) => row.count));
  const ranked = [...rows].sort((a, b) => b.count - a.count);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-xs font-semibold">Alerts cleared, by reason</h3>
        <span className="text-xs text-ink-secondary tabular-nums">{total} cleared</span>
      </div>
      {total === 0 ? (
        <p className="flex h-7 items-center rounded-sm border border-dashed border-rule-hair px-3 text-xs text-ink-secondary">
          No alerts cleared yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {ranked.map((row) => (
            <li
              key={row.reason}
              className="grid grid-cols-[minmax(0,10rem)_1fr_2rem] items-center gap-2 text-xs"
            >
              <span className="truncate text-ink-secondary">{CLOSE_REASON_LABELS[row.reason]}</span>
              <span className="h-2 rounded-full bg-band">
                <span
                  className="block h-2 rounded-full bg-green"
                  style={{ width: `${(row.count / max) * 100}%` }}
                />
              </span>
              <span className="text-right font-semibold tabular-nums">{row.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// What was decided so far: QA verdicts, how cases closed, and why alerts were cleared.
export function DecisionSplits({ figures }: { figures: Dashboard["dispositions"] }) {
  return (
    <div className="flex flex-col gap-5">
      <Split
        title="QA reviews"
        empty="No QA decisions yet."
        parts={[
          {
            key: "approved",
            label: "Approved",
            count: figures.qaReviews.approved,
            ink: "var(--green)",
          },
          {
            key: "returned",
            label: "Returned",
            count: figures.qaReviews.returned,
            ink: "var(--red)",
          },
        ]}
      />
      <Split
        title="Closed cases"
        empty="No cases closed yet."
        parts={[
          {
            key: "reviewed",
            label: "Closed after review",
            count: figures.caseOutcomes.closedReviewed,
            ink: "var(--green)",
          },
          {
            key: "escalated",
            label: "Closed and escalated",
            count: figures.caseOutcomes.closedEscalated,
            ink: "var(--red)",
          },
        ]}
      />
      <ReasonMeters rows={figures.alertCloseReasons} />
      {figures.qaReturnReasons.some((row) => row.count > 0) && (
        <p className="text-xs text-ink-secondary">
          Returned for:{" "}
          {figures.qaReturnReasons
            .filter((row) => row.count > 0)
            .map((row) => `${RETURN_REASON_LABELS[row.reason]} (${row.count})`)
            .join(", ")}
        </p>
      )}
    </div>
  );
}
