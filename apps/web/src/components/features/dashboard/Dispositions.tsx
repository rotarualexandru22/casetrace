import type { Dashboard } from "@casetrace/shared";
import { useId, type ReactNode } from "react";
import { CLOSE_REASON_LABELS } from "@/components/features/alerts/labels";
import { CASE_STATUS_LABELS } from "@/components/features/cases/labels";
import { RETURN_REASON_LABELS } from "@/components/features/qa/labels";
import { RowTh, Table, Td, Th } from "@/components/ui/Table";
import { BarFigure } from "./BarFigure";
import { CountLink } from "./CountLink";
import { caseStatusHref } from "./labels";

// One titled two-column schedule: what was decided, and how often.
function Schedule({
  title,
  unit,
  note,
  children,
}: {
  title: string;
  unit: string;
  note?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h3 id={id} className="text-xs font-semibold">
        {title}
      </h3>
      <Table aria-labelledby={id}>
        <thead>
          <tr>
            <Th>Reason or outcome</Th>
            <Th className="w-48">{unit}</Th>
          </tr>
        </thead>
        <tbody className="tabular-nums">{children}</tbody>
      </Table>
      {note && <p className="text-xs text-ink-secondary">{note}</p>}
    </div>
  );
}

// How alerts were cleared, how cases closed and why QA sent cases back.
export function Dispositions({ figures }: { figures: Dashboard["dispositions"] }) {
  const reasonMax = Math.max(0, ...figures.alertCloseReasons.map((row) => row.count));
  const returnMax = Math.max(0, ...figures.qaReturnReasons.map((row) => row.count));
  const outcomes = [
    { status: "closed_reviewed", count: figures.caseOutcomes.closedReviewed },
    { status: "closed_escalated", count: figures.caseOutcomes.closedEscalated },
  ] as const;
  const decisions =
    figures.alertCloseReasons.reduce((sum, row) => sum + row.count, 0) +
    figures.qaReviews.approved +
    figures.qaReviews.returned;
  if (decisions === 0) return <p className="py-2">No decision has been recorded yet.</p>;

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Schedule title="Alerts cleared as false positive, by reason" unit="Alerts">
        {figures.alertCloseReasons.map((row) => (
          <tr key={row.reason} className="hover:bg-band">
            <RowTh>{CLOSE_REASON_LABELS[row.reason]}</RowTh>
            <Td>
              <BarFigure value={row.count} max={reasonMax}>
                {row.count}
              </BarFigure>
            </Td>
          </tr>
        ))}
      </Schedule>

      <Schedule title="Closed cases, by outcome" unit="Cases">
        {outcomes.map((row) => (
          <tr key={row.status} className="hover:bg-band">
            <RowTh>{CASE_STATUS_LABELS[row.status]}</RowTh>
            <Td>
              <BarFigure value={row.count} max={Math.max(...outcomes.map((o) => o.count))}>
                <CountLink
                  value={row.count}
                  href={caseStatusHref(row.status)}
                  label={`${row.count} cases ${CASE_STATUS_LABELS[row.status]}`}
                />
              </BarFigure>
            </Td>
          </tr>
        ))}
      </Schedule>

      <Schedule
        title="QA returns, by reason"
        unit="Returns"
        note={`${figures.qaReviews.returned} returned and ${figures.qaReviews.approved} approved so far. A return can give several reasons, so the reasons may add up to more than the returns.`}
      >
        {figures.qaReturnReasons.map((row) => (
          <tr key={row.reason} className="hover:bg-band">
            <RowTh>{RETURN_REASON_LABELS[row.reason]}</RowTh>
            <Td>
              <BarFigure value={row.count} max={returnMax}>
                {row.count}
              </BarFigure>
            </Td>
          </tr>
        ))}
      </Schedule>
    </div>
  );
}
