"use client";

import { SAR_SOURCES, SAR_STATUSES, SAR_VIEWS } from "@casetrace/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Notice } from "@/components/ui/Notice";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useSession } from "@/hooks/use-session";
import { useSlow } from "@/hooks/use-slow";
import { PAGE_SIZES } from "@/lib/queue-params";
import { sarApi } from "@/lib/sar-api";
import { readSarState, sarSearch, statusPatch, type SarListState } from "@/lib/sar-params";
import { SAR_SOURCE_LABELS, SAR_STATUS_LABELS } from "./labels";
import { SarTable } from "./SarTable";
import { TakeNextButton } from "./TakeNextButton";

const VIEW_LABELS = { queue: "Queue", todo: "My to-do", mine: "Mine", all: "All filed" };
const VIEW_OPTIONS = SAR_VIEWS.map((value) => ({ value, label: VIEW_LABELS[value] }));
const SOURCE_OPTIONS = [
  { value: "", label: "Any source" },
  ...SAR_SOURCES.map((value) => ({ value, label: SAR_SOURCE_LABELS[value] })),
];
const STATUS_OPTIONS = [
  { value: "", label: "Any state" },
  ...SAR_STATUSES.filter((value) => value !== "discarded").map((value) => ({
    value,
    label: SAR_STATUS_LABELS[value],
  })),
];
const EMPTY_TITLES = {
  queue: "The queue is empty.",
  todo: "Nothing is waiting for you.",
  mine: "You have no SARs.",
  all: "No SARs have been filed.",
};

// SARs waiting in the queue, the caller's own, or every filed one.
export function SarList() {
  const params = useSearchParams();
  const user = useSession().data;
  const state = readSarState(new URLSearchParams(params.toString()));
  const query = sarSearch(state);
  const sars = useQuery({
    queryKey: ["sars", query],
    queryFn: () => sarApi.list(query),
    placeholderData: keepPreviousData,
  });
  const slow = useSlow(sars.isFetching);
  const rows = sars.data?.data ?? [];
  const total = sars.data?.total ?? 0;

  // The address bar records the view; changing a filter returns to the first page.
  function update(patch: Partial<SarListState>) {
    const search = sarSearch({ ...state, page: 1, ...patch });
    window.history.replaceState(null, "", search ? `/sars?${search}` : "/sars");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title="SARs"
        context={sars.data ? `${total} SAR${total === 1 ? "" : "s"}` : "Loading SARs"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {sars.isFetching && !sars.isPending && <Spinner label="Updating" />}
            {user && user.role !== "qa" && (
              <Link href="/sars/new" className="font-semibold underline">
                {user.role === "admin" ? "New referral" : "New SAR"}
              </Link>
            )}
            {user?.role === "analyst" && <TakeNextButton />}
          </div>
        }
      />
      <div
        role="search"
        aria-label="Filter SARs"
        className="flex flex-wrap items-end gap-2 border-b border-rule-hair bg-desk px-6 pt-2.5 pb-3"
      >
        <Select
          id="sar-view"
          label="View"
          fieldClassName="w-36"
          options={VIEW_OPTIONS}
          value={state.view}
          onChange={(e) => update({ view: SAR_VIEWS.find((v) => v === e.target.value) ?? "queue" })}
        />
        <Select
          id="sar-source"
          label="Source"
          fieldClassName="w-44"
          options={SOURCE_OPTIONS}
          value={state.source ?? ""}
          onChange={(e) => update({ source: SAR_SOURCES.find((v) => v === e.target.value) })}
        />
        <Select
          id="sar-status"
          label="State"
          fieldClassName="w-40"
          options={STATUS_OPTIONS}
          value={state.status ?? ""}
          onChange={(e) =>
            update(
              statusPatch(
                state,
                SAR_STATUSES.find((v) => v === e.target.value),
              ),
            )
          }
        />
        {(state.source || state.status) && (
          <Button variant="ghost" onClick={() => update({ source: undefined, status: undefined })}>
            Clear filters
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-paper">
        {slow && (
          <div className="px-6 py-4">
            <ServerNotice />
          </div>
        )}
        {sars.isError && (
          <div className="px-6 py-4">
            <Notice
              tone="error"
              action={<Button onClick={() => void sars.refetch()}>Retry</Button>}
            >
              {sars.error.message}
            </Notice>
          </div>
        )}
        {sars.isPending && (
          <div className="px-6 py-4">
            <Spinner label="Loading SARs" />
          </div>
        )}
        {rows.length > 0 && <SarTable rows={rows} />}
        {sars.data && rows.length === 0 && total > 0 && (
          <EmptyState
            title="This page is past the end of the list."
            action={<Button onClick={() => update({ page: 1 })}>Go to the first page</Button>}
          />
        )}
        {sars.data && total === 0 && (
          <EmptyState
            title={
              state.source || state.status
                ? "No SARs match these filters."
                : EMPTY_TITLES[state.view]
            }
          >
            An analyst writes a SAR from alerts or about a customer; referrals arrive in the queue.
          </EmptyState>
        )}
      </div>
      <Pagination
        page={state.page}
        pageSize={state.pageSize}
        total={total}
        pageSizes={PAGE_SIZES}
        onPage={(page) => update({ page })}
        onPageSize={(size) => update({ pageSize: size as SarListState["pageSize"] })}
      />
    </div>
  );
}
