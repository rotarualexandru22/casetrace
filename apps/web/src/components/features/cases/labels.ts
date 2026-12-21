import type { CasePriority, CaseStatus, RfiOutcome, RfiStage } from "@casetrace/shared";
import { alertReference } from "@/lib/format";

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  pending_rfi: "Awaiting RFI",
  pending_qa: "Awaiting QA",
  closed_reviewed: "Closed after review",
  closed_escalated: "Closed: escalated",
};

export const PRIORITY_LABELS: Record<CasePriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const RFI_STAGE_LABELS: Record<RfiStage, string> = {
  waiting: "RFI waiting",
  first_reminder_due: "First reminder due",
  final_reminder_due: "Final reminder due",
  decision_due: "RFI overdue",
  reply_received: "Reply to assess",
  closed: "RFI closed",
};

export const RFI_OUTCOME_LABELS: Record<RfiOutcome, string> = {
  satisfactory: "Satisfactory",
  insufficient: "Insufficient",
  no_response: "No response",
};

// A case opened from an alert keeps that alert's name (AL-0030); one opened from a SAR is CS-0001.
export const caseReference = (id: number, originAlertId?: number | null) =>
  originAlertId ? alertReference(originAlertId) : `CS-${String(id).padStart(4, "0")}`;

const DAY_MS = 24 * 60 * 60 * 1000;

// Where a case stands against its due date; closed cases no longer run against it.
export function slaState(
  item: { slaDueAt: string; slaBreached: boolean; status: CaseStatus },
  now: number,
): { tone: "red" | "ochre" | "neutral"; text: string } {
  if (item.status.startsWith("closed")) return { tone: "neutral", text: "Closed" };
  const days = Math.ceil(Math.abs(Date.parse(item.slaDueAt) - now) / DAY_MS);
  const span = `${days} day${days === 1 ? "" : "s"}`;
  if (item.slaBreached) return { tone: "red", text: `Overdue by ${span}` };
  return { tone: days <= 3 ? "ochre" : "neutral", text: `Due in ${span}` };
}
