import {
  SAR_SOURCES,
  SAR_STATUSES,
  SAR_VIEWS,
  type SarSource,
  type SarStatus,
} from "@casetrace/shared";
import { PAGE_SIZES } from "./queue-params";

export interface SarListState {
  view: (typeof SAR_VIEWS)[number];
  source: SarSource | undefined;
  status: SarStatus | undefined;
  page: number;
  pageSize: (typeof PAGE_SIZES)[number];
}

export const DEFAULT_SARS: SarListState = {
  view: "queue",
  source: undefined,
  status: undefined,
  page: 1,
  pageSize: 25,
};

// Reads the SAR list view from the address bar; anything invalid falls back to the default.
export function readSarState(params: URLSearchParams): SarListState {
  const page = Number(params.get("page"));
  return {
    view: SAR_VIEWS.find((value) => value === params.get("view")) ?? "queue",
    source: SAR_SOURCES.find((value) => value === params.get("source")),
    status: SAR_STATUSES.find((value) => value === params.get("status")),
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    pageSize: PAGE_SIZES.find((size) => size === Number(params.get("pageSize"))) ?? 25,
  };
}

// Writes the view back, leaving defaults out; the same string is the API's list query.
export function sarSearch(state: SarListState): string {
  const params = new URLSearchParams();
  if (state.view !== DEFAULT_SARS.view) params.set("view", state.view);
  if (state.source) params.set("source", state.source);
  if (state.status) params.set("status", state.status);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize !== DEFAULT_SARS.pageSize) params.set("pageSize", String(state.pageSize));
  return params.toString();
}

// Choosing a state: drafts belong to their author, so "Draft" moves the queue or all-filed view to "Mine".
export function statusPatch(
  state: SarListState,
  status: SarStatus | undefined,
): Partial<SarListState> {
  const ownOnly = status === "draft" && (state.view === "queue" || state.view === "all");
  return { status, ...(ownOnly && { view: "mine" as const }) };
}
