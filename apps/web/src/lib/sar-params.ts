import { SAR_SOURCES, SAR_VIEWS, type SarSource } from "@casetrace/shared";
import { PAGE_SIZES } from "./queue-params";

export interface SarListState {
  view: (typeof SAR_VIEWS)[number];
  source: SarSource | undefined;
  page: number;
  pageSize: (typeof PAGE_SIZES)[number];
}

export const DEFAULT_SARS: SarListState = {
  view: "queue",
  source: undefined,
  page: 1,
  pageSize: 25,
};

// Reads the SAR list view from the address bar; anything invalid falls back to the default.
export function readSarState(params: URLSearchParams): SarListState {
  const page = Number(params.get("page"));
  return {
    view: SAR_VIEWS.find((value) => value === params.get("view")) ?? "queue",
    source: SAR_SOURCES.find((value) => value === params.get("source")),
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    pageSize: PAGE_SIZES.find((size) => size === Number(params.get("pageSize"))) ?? 25,
  };
}

// Writes the view back, leaving defaults out; the same string is the API's list query.
export function sarSearch(state: SarListState): string {
  const params = new URLSearchParams();
  if (state.view !== DEFAULT_SARS.view) params.set("view", state.view);
  if (state.source) params.set("source", state.source);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize !== DEFAULT_SARS.pageSize) params.set("pageSize", String(state.pageSize));
  return params.toString();
}
