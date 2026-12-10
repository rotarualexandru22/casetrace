import type { AlertStatus, CaseAgeBand, CasePriority, CaseStatus } from "@casetrace/shared";
import { caseSearch, DEFAULT_CASES } from "@/lib/case-params";
import { DEFAULT_QUEUE, queueSearch } from "@/lib/queue-params";

export const AGE_BAND_LABELS: Record<CaseAgeBand, string> = {
  "0_5": "0–5 days",
  "6_10": "6–10 days",
  "11_20": "11–20 days",
  "21_30": "21–30 days",
  over_30: "Over 30 days",
};

// Bar length as a percentage of the largest value in the same schedule.
export function barPercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0;
  return Math.min(100, (value / max) * 100);
}

// The alert queue filtered to one rule, and to one status unless all are wanted.
export function alertsHref(rule: string, status: AlertStatus | "all"): string {
  return `/alerts?${queueSearch({ ...DEFAULT_QUEUE, rule, status })}`;
}

export function caseStatusHref(status: CaseStatus): string {
  return `/cases?${caseSearch({ ...DEFAULT_CASES, status })}`;
}

// Open cases past their due date with one priority.
export function pastDueHref(priority: CasePriority): string {
  return `/cases?${caseSearch({ ...DEFAULT_CASES, priority, breached: "true" })}`;
}
