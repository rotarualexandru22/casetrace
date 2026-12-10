"use client";

import { ALERT_STATUSES, type AlertSummary, type SessionUser } from "@casetrace/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Notice } from "@/components/ui/Notice";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/ToastProvider";
import { useMediaQuery } from "@/hooks/use-client-value";
import { useSlow } from "@/hooks/use-slow";
import { api } from "@/lib/api";
import {
  apiAlertQuery,
  isReversedRange,
  PAGE_SIZES,
  queueSearch,
  readQueueState,
  type QueueState,
} from "@/lib/queue-params";
import { canTriage } from "@/lib/roles";
import { AlertDrawer, DRAWER_TITLE_ID } from "./AlertDrawer";
import { AlertStatusMark } from "./AlertStatusMark";
import { AlertTable } from "./AlertTable";
import { clearedFilters, hasFilters, QueueFilters } from "./QueueFilters";
import { useSingleKeyShortcuts } from "./shortcut-preference";
import { ShortcutHelp } from "./ShortcutHelp";
import { useTriage } from "./use-triage";

// At this width the evidence sits beside the queue; below it, over the queue.
const DOCKED = "(min-width: 80rem)";

const focusRow = (id: number) =>
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>(`[data-alert-row="${id}"]`)?.focus(),
  );

export function AlertQueue({ user }: { user: SessionUser }) {
  const params = useSearchParams();
  const state = readQueueState(new URLSearchParams(params.toString()));
  const docked = useMediaQuery(DOCKED);
  const notify = useToast();
  const triage = useTriage();
  const [singleKeys, setSingleKeys] = useSingleKeyShortcuts();
  const [helpOpen, setHelpOpen] = useState(false);
  const [focused, setFocused] = useState<number>();
  const [closingId, setClosingId] = useState<number>();
  const heading = useRef<HTMLDivElement>(null);

  const query = apiAlertQuery(state);
  const reversed = isReversedRange(state);
  const alerts = useQuery({
    queryKey: ["alerts", query],
    queryFn: () => api.alerts(query),
    placeholderData: keepPreviousData,
    enabled: !reversed,
  });
  const rules = useQuery({ queryKey: ["rules"], queryFn: api.rules, staleTime: Infinity });
  const slow = useSlow(alerts.isFetching);

  const rows = alerts.data?.data ?? [];
  const total = alerts.data?.total ?? 0;
  const openId = state.alert;
  // The row that Tab lands on: the last focused one, else the open one, else the first.
  const activeId = [focused, openId, rows[0]?.id].find((id) => rows.some((row) => row.id === id));

  // The address bar is the single record of the view, so reloading or sharing keeps it.
  function update(patch: Partial<QueueState>) {
    const keepsPage = Object.keys(patch).every((key) => key === "alert" || key === "page");
    const search = queueSearch({ ...state, ...(!keepsPage && { page: 1 }), ...patch });
    window.history.replaceState(null, "", search ? `/alerts?${search}` : "/alerts");
  }

  function open(id: number) {
    setFocused(id);
    if (id !== closingId) setClosingId(undefined);
    update({ alert: id });
  }

  function dismiss() {
    const id = openId;
    setClosingId(undefined);
    update({ alert: undefined });
    if (id) focusRow(id);
  }

  // After clearing an alert, carry on with its neighbour.
  function afterClose(id: number) {
    setClosingId((current) => (current === id ? undefined : current));
    // The analyst has moved on while the request was pending; leave their view alone.
    if (openId !== id) return;
    const index = rows.findIndex((row) => row.id === id);
    const next = index >= 0 ? (rows[index + 1] ?? rows[index - 1]) : undefined;
    if (next) {
      setFocused(next.id);
      update({ alert: docked ? next.id : undefined });
      focusRow(next.id);
    } else {
      update({ alert: undefined });
      heading.current?.focus();
    }
  }

  // A slow response must act on the view as it is now, not as it was when the request left.
  const latestAfterClose = useRef(afterClose);
  useLayoutEffect(() => {
    latestAfterClose.current = afterClose;
  });

  function assign(row: AlertSummary | undefined) {
    if (!row) return;
    if (!canTriage(user.role)) return notify("Only analysts can triage alerts.", "error");
    if (row.status !== "open") return notify("Only unreviewed alerts can be assigned.", "error");
    triage.assign.mutate(row.id);
  }

  function startClosing(row: AlertSummary) {
    if (!canTriage(user.role)) return notify("Only analysts can triage alerts.", "error");
    if (row.status !== "in_review" || row.assigneeId !== user.id) {
      return notify("Assign the alert to yourself first.", "error");
    }
    open(row.id);
    setClosingId(row.id);
  }

  function onRowKey(event: KeyboardEvent<HTMLTableRowElement>, row: AlertSummary) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // A button inside the row handles its own Enter.
    if (event.target !== event.currentTarget) return;
    const letter = singleKeys ? event.key : "";
    const index = rows.findIndex((item) => item.id === row.id);
    const step = event.key === "ArrowDown" || letter === "j" ? 1 : 0;
    const back = event.key === "ArrowUp" || letter === "k" ? 1 : 0;

    if (step || back) {
      const next = rows[index + step - back];
      if (next) {
        focusRow(next.id);
        // With the evidence docked, it follows the cursor.
        if (openId && docked) open(next.id);
      }
    } else if (event.key === "Enter") open(row.id);
    else if (letter === "a") assign(row);
    else if (letter === "x") startClosing(row);
    else if (letter === "?") setHelpOpen(true);
    else return;
    event.preventDefault();
  }

  const drawer = openId !== undefined && (
    <AlertDrawer
      key={openId}
      alertId={openId}
      row={rows.find((row) => row.id === openId)}
      user={user}
      triage={triage}
      closing={closingId === openId}
      onClosingChange={(closing) => setClosingId(closing ? openId : undefined)}
      onClosed={(id) => latestAfterClose.current(id)}
      onDismiss={dismiss}
    />
  );

  const emptyView = () => {
    if (total > 0) {
      return (
        <EmptyState
          title="This page is past the end of the list."
          action={<Button onClick={() => update({ page: 1 })}>Go to the first page</Button>}
        />
      );
    }
    if (hasFilters(state)) {
      return (
        <EmptyState
          title="No alerts match these filters."
          action={<Button onClick={() => update(clearedFilters)}>Clear all filters</Button>}
        />
      );
    }
    return (
      <EmptyState title="No unreviewed alerts.">
        Alerts appear here after the rules engine runs. Choose another review state to see handled
        alerts.
      </EmptyState>
    );
  };

  return (
    <div
      className="flex min-h-0 flex-1"
      onKeyDown={(event) => {
        // Escape inside a dialog closes that dialog only.
        const inDialog = (event.target as Element).closest("dialog");
        if (event.key === "Escape" && openId && docked && !inDialog && !event.defaultPrevented) {
          dismiss();
        }
      }}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <div ref={heading} tabIndex={-1}>
          <PageHeader
            title="Alert queue"
            context={
              alerts.data
                ? `${total} alert${total === 1 ? "" : "s"}${hasFilters(state) ? " matching" : " unreviewed"}`
                : "Loading alerts"
            }
            actions={
              <div className="flex items-center gap-3">
                {alerts.isFetching && !alerts.isPending && <Spinner label="Updating" />}
                <Button onClick={() => setHelpOpen(true)}>Keyboard shortcuts</Button>
              </div>
            }
          />
        </div>
        <QueueFilters state={state} rules={rules.data?.data ?? []} onChange={update} />
        <div className="flex flex-wrap gap-x-5 gap-y-1 border-b border-rule-hair bg-paper px-6 py-1.5 text-xs text-ink-secondary">
          {ALERT_STATUSES.map((status) => (
            <AlertStatusMark key={status} status={status} showLabel />
          ))}
        </div>
        <div className="@container min-h-0 flex-1 overflow-auto bg-paper">
          {slow && (
            <div className="p-4">
              <ServerNotice />
            </div>
          )}
          {alerts.isError && (
            <div className="p-4">
              <Notice
                tone="error"
                action={<Button onClick={() => void alerts.refetch()}>Retry</Button>}
              >
                {alerts.error.message}
              </Notice>
            </div>
          )}
          {reversed ? (
            <EmptyState title="The activity range ends before it starts." />
          ) : (
            (alerts.isPending || rows.length > 0) && (
              <AlertTable
                rows={rows}
                loading={alerts.isPending}
                user={user}
                sort={state.sort}
                openId={openId}
                activeId={activeId}
                assigningId={triage.assign.isPending ? triage.assign.variables : undefined}
                onSort={(sort) => update({ sort })}
                onOpen={open}
                onActivate={setFocused}
                onAssign={(id) => assign(rows.find((row) => row.id === id))}
                onRowKey={onRowKey}
              />
            )
          )}
          {!reversed && alerts.data && rows.length === 0 && emptyView()}
        </div>
        {/* Paging means nothing for an empty list, so it appears only once there are alerts. */}
        {!(alerts.data && total === 0) && (
          <Pagination
            page={state.page}
            pageSize={state.pageSize}
            total={total}
            pageSizes={PAGE_SIZES}
            onPage={(page) => update({ page, alert: undefined })}
            onPageSize={(size) => update({ pageSize: size as QueueState["pageSize"] })}
          />
        )}
      </div>

      {drawer && docked && (
        <aside
          aria-labelledby={DRAWER_TITLE_ID}
          className="w-[35rem] shrink-0 border-l border-rule-hair"
        >
          {drawer}
        </aside>
      )}
      {/* Below the top bar, so the role and sign-out stay in view. */}
      {drawer && !docked && (
        <Modal
          labelledBy={DRAWER_TITLE_ID}
          onClose={dismiss}
          className="mt-11 mr-0 mb-0 ml-auto h-[calc(100dvh-2.75rem)] max-h-[calc(100dvh-2.75rem)] w-[35rem] max-w-full"
        >
          {drawer}
        </Modal>
      )}
      {helpOpen && (
        <ShortcutHelp
          singleKeys={singleKeys}
          onSingleKeysChange={setSingleKeys}
          onClose={() => setHelpOpen(false)}
        />
      )}
    </div>
  );
}
