import {
  CASE_PRIORITIES,
  CASE_STATUSES,
  type CasePriority,
  type CaseStatus,
} from "@casetrace/shared";
import { PAGE_SIZES } from "./queue-params";

export interface CaseListState {
  status: CaseStatus | undefined;
  priority: CasePriority | undefined;
  assignee: "me" | undefined;
  breached: "true" | undefined;
  page: number;
  pageSize: (typeof PAGE_SIZES)[number];
}

export const DEFAULT_CASES: CaseListState = {
  status: undefined,
  priority: undefined,
  assignee: undefined,
  breached: undefined,
  page: 1,
  pageSize: 25,
};

// Reads the case list view from the address bar; anything invalid falls back to the default.
export function readCaseState(params: URLSearchParams): CaseListState {
  const page = Number(params.get("page"));
  return {
    status: CASE_STATUSES.find((value) => value === params.get("status")),
    priority: CASE_PRIORITIES.find((value) => value === params.get("priority")),
    assignee: params.get("assignee") === "me" ? "me" : undefined,
    breached: params.get("breached") === "true" ? "true" : undefined,
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    pageSize: PAGE_SIZES.find((size) => size === Number(params.get("pageSize"))) ?? 25,
  };
}

// Writes the view back, leaving defaults out; the same string is the API's list query.
export function caseSearch(state: CaseListState): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(state)) {
    if (value !== undefined && value !== DEFAULT_CASES[name as keyof CaseListState]) {
      params.set(name, String(value));
    }
  }
  return params.toString();
}
