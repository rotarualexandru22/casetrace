import type { CaseStatus } from "@casetrace/shared";
import { HttpError } from "../../utils/http-error.js";

// The case state machine: every status and the statuses it may move to.
export const CASE_TRANSITIONS: Record<CaseStatus, readonly CaseStatus[]> = {
  open: ["in_progress"],
  in_progress: ["pending_rfi", "pending_qa"],
  pending_rfi: ["in_progress"],
  pending_qa: ["in_progress", "closed_reviewed", "closed_escalated"],
  closed_reviewed: [],
  closed_escalated: [],
};

// Statuses in which the owner is still investigating and may change the case.
export const WORKABLE_STATUSES: readonly CaseStatus[] = ["open", "in_progress", "pending_rfi"];

export function canTransition(from: CaseStatus, to: CaseStatus): boolean {
  return CASE_TRANSITIONS[from].includes(to);
}

// Rejects any move the state machine does not list.
export function assertTransition(from: CaseStatus, to: CaseStatus): void {
  if (!canTransition(from, to)) {
    throw new HttpError(409, "invalid_transition", `A case cannot move from ${from} to ${to}.`);
  }
}
