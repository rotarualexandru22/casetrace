import type { CasePriority } from "@casetrace/shared";

export const DAY_MS = 24 * 60 * 60 * 1000;

// Demo service levels in days from opening; not regulatory deadlines.
export const SLA_DAYS: Record<CasePriority, number> = { high: 10, medium: 20, low: 30 };

const PRIORITY_RANK: Record<CasePriority, number> = { low: 0, medium: 1, high: 2 };

// Priority follows the highest alert score in the case.
export function priorityForScore(score: number): CasePriority {
  if (score >= 80) return "high";
  if (score >= 50) return "medium";
  return "low";
}

export function higherPriority(a: CasePriority, b: CasePriority): CasePriority {
  return PRIORITY_RANK[a] >= PRIORITY_RANK[b] ? a : b;
}

// The due date always counts from when the case was opened.
export function slaDueAt(openedAt: Date, priority: CasePriority): Date {
  return new Date(openedAt.getTime() + SLA_DAYS[priority] * DAY_MS);
}
