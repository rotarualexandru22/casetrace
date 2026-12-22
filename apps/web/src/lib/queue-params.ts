import {
  ALERT_ASSIGNEE_FILTERS,
  ALERT_SORTS,
  ALERT_STATUSES,
  SORT_ORDERS,
  type AlertStatus,
} from "@casetrace/shared";

export const PAGE_SIZES = [25, 50, 100] as const;

export interface QueueState {
  status: AlertStatus | "all";
  rule: string | undefined;
  minScore: number | undefined;
  // Calendar days (UTC), both inclusive.
  from: string | undefined;
  to: string | undefined;
  assignee: (typeof ALERT_ASSIGNEE_FILTERS)[number] | undefined;
  sort: (typeof ALERT_SORTS)[number];
  order: (typeof SORT_ORDERS)[number];
  page: number;
  pageSize: (typeof PAGE_SIZES)[number];
  alert: number | undefined;
}

export const DEFAULT_QUEUE: QueueState = {
  status: "open",
  rule: undefined,
  minScore: undefined,
  from: undefined,
  to: undefined,
  assignee: undefined,
  sort: "score",
  order: "desc",
  page: 1,
  pageSize: 25,
  alert: undefined,
};

const DAY_MS = 24 * 60 * 60 * 1000;

function oneOf<T extends string | number>(value: unknown, allowed: readonly T[]): T | undefined {
  return allowed.find((item) => item === value);
}

function integer(value: string | null, min: number, max: number): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const number = Number(value);
  return number >= min && number <= max ? number : undefined;
}

function day(value: string | null): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : undefined;
}

// Reads the queue view from the address bar; anything invalid falls back to the default.
export function readQueueState(params: URLSearchParams): QueueState {
  const rule = params.get("rule");
  return {
    status: oneOf(params.get("status"), [...ALERT_STATUSES, "all"] as const) ?? "open",
    rule: rule && /^[A-Z0-9_]{2,40}$/.test(rule) ? rule : undefined,
    minScore: integer(params.get("minScore"), 1, 100),
    from: day(params.get("from")),
    to: day(params.get("to")),
    assignee: oneOf(params.get("assignee"), ALERT_ASSIGNEE_FILTERS),
    sort: oneOf(params.get("sort"), ALERT_SORTS) ?? "score",
    order: oneOf(params.get("order"), SORT_ORDERS) ?? "desc",
    page: integer(params.get("page"), 1, 10_000) ?? 1,
    pageSize: oneOf(Number(params.get("pageSize")), PAGE_SIZES) ?? 25,
    alert: integer(params.get("alert"), 1, Number.MAX_SAFE_INTEGER),
  };
}

// Writes the view back, leaving defaults out to keep addresses short.
export function queueSearch(state: QueueState): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(state)) {
    if (value !== undefined && value !== DEFAULT_QUEUE[name as keyof QueueState]) {
      params.set(name, String(value));
    }
  }
  return params.toString();
}

// Translates the view into the API's list query.
export function apiAlertQuery(state: QueueState): string {
  const params = new URLSearchParams({
    sort: state.sort,
    order: state.order,
    page: String(state.page),
    pageSize: String(state.pageSize),
  });
  if (state.status !== "all") params.set("status", state.status);
  if (state.rule) params.set("ruleCode", state.rule);
  if (state.minScore) params.set("minScore", String(state.minScore));
  if (state.assignee) params.set("assignee", state.assignee);
  if (state.from) params.set("periodFrom", `${state.from}T00:00:00.000Z`);
  if (state.to) {
    // The API's end is exclusive, so the chosen last day is included whole.
    params.set("periodTo", new Date(Date.parse(`${state.to}T00:00:00Z`) + DAY_MS).toISOString());
  }
  return params.toString();
}

export function isReversedRange(state: QueueState): boolean {
  return Boolean(state.from && state.to && state.from > state.to);
}

// Changing the owner filter: your own alerts are never unreviewed (taking one starts its review),
// so "Me" widens the default "Unreviewed" state to all states instead of always showing nothing.
export function ownerPatch(
  state: QueueState,
  assignee: QueueState["assignee"],
): Partial<QueueState> {
  const widen = assignee === "me" && state.status === DEFAULT_QUEUE.status;
  return { assignee, ...(widen && { status: "all" as const }) };
}
