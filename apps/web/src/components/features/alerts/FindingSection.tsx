import type { AlertSummary, AlertDetail } from "@casetrace/shared";
import { formatDateTime, formatPeriod } from "@/lib/format";
import { AlertStatusMark } from "./AlertStatusMark";
import { DrawerSection, Facts } from "./DrawerSection";
import { capitalize, CLOSE_REASON_LABELS } from "./labels";

export function FindingSection({
  alert,
  detail,
  userId,
}: {
  alert: AlertSummary;
  detail: AlertDetail | undefined;
  userId: number;
}) {
  const owner = alert.assigneeId === userId ? "You" : (alert.assigneeName ?? "Unassigned");

  return (
    <DrawerSection number={1} title="Finding">
      <p className="max-w-[70ch] text-sm">{alert.summary}</p>
      <Facts
        items={[
          ["Alert score", `${alert.score} of 100`],
          ["Rule severity", capitalize(alert.rule.severity)],
          ["Review state", <AlertStatusMark key="mark" status={alert.status} showLabel />],
          ["Owner", owner],
          ["Activity period", `${formatPeriod(alert.periodStart, alert.periodEnd)} (UTC)`],
          ["Alert created", `${formatDateTime(alert.createdAt)} UTC`],
          [
            "Rule",
            <span key="rule" className="font-mono text-xs font-medium">
              {alert.rule.code}
              {detail && ` v${detail.ruleVersion}`}
            </span>,
          ],
        ]}
      />
      {detail?.closure && (
        <div className="rounded-md border border-green/40 bg-green-wash p-3">
          <Facts
            items={[
              ["Cleared by", detail.closure.closedByName],
              ["Cleared at", `${formatDateTime(detail.closure.closedAt)} UTC`],
              ["Reason", CLOSE_REASON_LABELS[detail.closure.reason]],
              [
                "Note",
                <span key="note" className="whitespace-pre-wrap">
                  {detail.closure.note}
                </span>,
              ],
            ]}
          />
        </div>
      )}
    </DrawerSection>
  );
}
