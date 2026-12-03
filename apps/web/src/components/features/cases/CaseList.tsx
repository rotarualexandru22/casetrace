"use client";

import { CASE_PRIORITIES, CASE_STATUSES } from "@casetrace/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Notice } from "@/components/ui/Notice";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useSlow } from "@/hooks/use-slow";
import { caseApi } from "@/lib/case-api";
import { caseSearch, DEFAULT_CASES, readCaseState, type CaseListState } from "@/lib/case-params";
import { PAGE_SIZES } from "@/lib/queue-params";
import { CaseTable } from "./CaseTable";
import { CASE_STATUS_LABELS, PRIORITY_LABELS } from "./labels";

const STATUS_OPTIONS = [
  { value: "", label: "All states" },
  ...CASE_STATUSES.map((value) => ({ value, label: CASE_STATUS_LABELS[value] })),
];
const PRIORITY_OPTIONS = [
  { value: "", label: "Any priority" },
  ...CASE_PRIORITIES.map((value) => ({ value, label: PRIORITY_LABELS[value] })),
];
const OWNER_OPTIONS = [
  { value: "", label: "Anyone" },
  { value: "me", label: "Me" },
];
const SLA_OPTIONS = [
  { value: "", label: "Any due date" },
  { value: "true", label: "SLA breached" },
];

// The case list: open cases first, the most urgent due date on top.
export function CaseList() {
  const params = useSearchParams();
  const state = readCaseState(new URLSearchParams(params.toString()));
  const query = caseSearch(state);
  const cases = useQuery({
    queryKey: ["cases", query],
    queryFn: () => caseApi.list(query),
    placeholderData: keepPreviousData,
  });
  const slow = useSlow(cases.isFetching);
  const rows = cases.data?.data ?? [];
  const total = cases.data?.total ?? 0;
  const filtered = Boolean(state.status || state.priority || state.assignee || state.breached);

  // The address bar records the view; changing a filter returns to the first page.
  function update(patch: Partial<CaseListState>) {
    const search = caseSearch({ ...state, page: 1, ...patch });
    window.history.replaceState(null, "", search ? `/cases?${search}` : "/cases");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title="Cases"
        context={cases.data ? `${total} case${total === 1 ? "" : "s"}` : "Loading cases"}
        actions={cases.isFetching && !cases.isPending && <Spinner label="Updating" />}
      />
      <div
        role="search"
        aria-label="Filter cases"
        className="flex flex-wrap items-end gap-2 border-b border-rule-hair bg-band px-4 py-2"
      >
        <Select
          id="case-status"
          label="Case state"
          fieldClassName="w-44"
          options={STATUS_OPTIONS}
          value={state.status ?? ""}
          onChange={(e) => update({ status: CASE_STATUSES.find((v) => v === e.target.value) })}
        />
        <Select
          id="case-priority"
          label="Priority"
          fieldClassName="w-36"
          options={PRIORITY_OPTIONS}
          value={state.priority ?? ""}
          onChange={(e) => update({ priority: CASE_PRIORITIES.find((v) => v === e.target.value) })}
        />
        <Select
          id="case-owner"
          label="Owner"
          fieldClassName="w-32"
          options={OWNER_OPTIONS}
          value={state.assignee ?? ""}
          onChange={(e) => update({ assignee: e.target.value ? "me" : undefined })}
        />
        <Select
          id="case-sla"
          label="SLA"
          fieldClassName="w-36"
          options={SLA_OPTIONS}
          value={state.breached ?? ""}
          onChange={(e) => update({ breached: e.target.value ? "true" : undefined })}
        />
        {filtered && (
          <Button variant="ghost" onClick={() => update(DEFAULT_CASES)}>
            Clear all
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-paper">
        {slow && (
          <div className="p-4">
            <ServerNotice />
          </div>
        )}
        {cases.isError && (
          <div className="p-4">
            <Notice
              tone="error"
              action={<Button onClick={() => void cases.refetch()}>Retry</Button>}
            >
              {cases.error.message}
            </Notice>
          </div>
        )}
        {cases.isPending && (
          <div className="p-4">
            <Spinner label="Loading cases" />
          </div>
        )}
        {rows.length > 0 && <CaseTable rows={rows} now={cases.dataUpdatedAt} />}
        {cases.data && rows.length === 0 && total > 0 && (
          <EmptyState
            title="This page is past the end of the list."
            action={<Button onClick={() => update({ page: 1 })}>Go to the first page</Button>}
          />
        )}
        {cases.data && total === 0 && (
          <EmptyState
            title={filtered ? "No cases match these filters." : "No cases yet."}
            action={
              filtered && <Button onClick={() => update(DEFAULT_CASES)}>Clear filters</Button>
            }
          >
            {!filtered && "An analyst opens a case from an alert they own, using the alert queue."}
          </EmptyState>
        )}
      </div>
      <Pagination
        page={state.page}
        pageSize={state.pageSize}
        total={total}
        pageSizes={PAGE_SIZES}
        onPage={(page) => update({ page })}
        onPageSize={(size) => update({ pageSize: size as CaseListState["pageSize"] })}
      />
    </div>
  );
}
