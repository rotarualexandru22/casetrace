import type { AlertSummary, SessionUser } from "@casetrace/shared";
import type { KeyboardEvent, ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { SortIcon } from "@/components/ui/icons";
import { Table, Td, Th } from "@/components/ui/Table";
import { alertReference, formatPeriod } from "@/lib/format";
import type { QueueState } from "@/lib/queue-params";
import { canTriage } from "@/lib/roles";
import { AlertStatusMark } from "./AlertStatusMark";
import { splitAmounts, TYPOLOGY_LABELS } from "./labels";
import { SeverityMark } from "./SeverityMark";

// Columns appear as the schedule itself gets wider, so an open drawer drops the least needed.
const OWNER = "hidden @2xl:table-cell";
const PERIOD = "hidden @4xl:table-cell";
const FINDING = "hidden @6xl:table-cell";

export function AlertTable({
  rows,
  loading,
  user,
  sort,
  order,
  openId,
  activeId,
  assigningId,
  onSort,
  onOpen,
  onActivate,
  onAssign,
  onRowKey,
}: {
  rows: AlertSummary[];
  loading: boolean;
  user: SessionUser;
  sort: QueueState["sort"];
  order: QueueState["order"];
  openId: number | undefined;
  activeId: number | undefined;
  assigningId: number | undefined;
  onSort: (sort: QueueState["sort"], order: QueueState["order"]) => void;
  onOpen: (id: number) => void;
  onActivate: (id: number) => void;
  onAssign: (id: number) => void;
  onRowKey: (event: KeyboardEvent<HTMLTableRowElement>, row: AlertSummary) => void;
}) {
  // A click on the sorted column flips its direction; another column starts highest first.
  const sortHeader = (value: QueueState["sort"], label: ReactNode) => (
    <button
      type="button"
      onClick={() => onSort(value, sort === value && order === "desc" ? "asc" : "desc")}
      className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-sm font-semibold tracking-[0.06em] uppercase hover:text-ink"
    >
      {label}
      {sort === value && (
        <span
          className={`inline-flex transition-transform duration-150 ${order === "asc" ? "rotate-180" : ""}`}
        >
          <SortIcon />
        </span>
      )}
    </button>
  );
  const sorted = (value: QueueState["sort"]) =>
    sort === value ? (order === "asc" ? "ascending" : "descending") : undefined;

  return (
    <Table>
      <caption className="sr-only">
        Alerts. Use the arrow keys to move between rows and Enter to open the evidence.
      </caption>
      <thead>
        <tr>
          <Th className="w-10 pl-6">
            <span className="sr-only">Review state</span>
          </Th>
          <Th>Reference</Th>
          <Th className="text-right" aria-sort={sorted("score")}>
            {sortHeader("score", "Score")}
          </Th>
          <Th>Customer</Th>
          <Th>Rule</Th>
          <Th className={FINDING}>Finding</Th>
          <Th className={PERIOD} aria-sort={sorted("activity")}>
            {sortHeader("activity", "Activity period (UTC)")}
          </Th>
          <Th className={OWNER}>Owner</Th>
        </tr>
      </thead>
      <tbody>
        {loading &&
          Array.from({ length: 12 }, (_, index) => (
            <tr key={index} aria-hidden="true">
              <Td colSpan={8} className="px-6">
                <div className="h-3 animate-pulse rounded-full bg-band" />
              </Td>
            </tr>
          ))}
        {rows.map((row) => {
          const open = row.id === openId;
          const active = row.id === activeId;
          return (
            <tr
              key={row.id}
              data-alert-row={row.id}
              tabIndex={active ? 0 : -1}
              aria-current={open ? "true" : undefined}
              onClick={() => onOpen(row.id)}
              onFocus={() => onActivate(row.id)}
              onKeyDown={(event) => onRowKey(event, row)}
              className={`cursor-pointer -outline-offset-2 ${
                open ? "bg-selected outline-2 outline-accent" : "bg-paper hover:bg-band"
              }`}
            >
              <Td className="pl-6">
                <AlertStatusMark status={row.status} />
              </Td>
              <Td className="font-mono text-xs font-medium whitespace-nowrap">
                {alertReference(row.id)}
              </Td>
              <Td className="text-right font-bold tabular-nums">{row.score}</Td>
              <Td className="w-1/5 max-w-0">
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className="truncate" title={row.customer.name}>
                    {row.customer.name}
                  </span>
                  {row.customer.riskRating === "high" && (
                    <span className="shrink-0 text-label font-bold tracking-[0.06em] text-ink-secondary uppercase">
                      High risk
                    </span>
                  )}
                </span>
              </Td>
              <Td className="whitespace-nowrap">
                <span className="inline-flex items-center gap-2">
                  <SeverityMark severity={row.rule.severity} />
                  {TYPOLOGY_LABELS[row.rule.typology]}
                </span>
              </Td>
              {/* Euro amounts stay in full ink so the deciding figure reads first. */}
              <Td className={`w-2/5 max-w-0 truncate text-ink-secondary ${FINDING}`}>
                <span title={row.summary}>
                  {splitAmounts(row.summary).map((part, index) =>
                    part.amount ? (
                      <span key={index} className="font-semibold text-ink tabular-nums">
                        {part.text}
                      </span>
                    ) : (
                      part.text
                    ),
                  )}
                </span>
              </Td>
              <Td className={`whitespace-nowrap ${PERIOD}`}>
                {formatPeriod(row.periodStart, row.periodEnd)}
              </Td>
              <Td className={`whitespace-nowrap ${OWNER}`}>
                {row.assigneeId === null && row.status === "open" && canTriage(user.role) ? (
                  <Button
                    size="sm"
                    tabIndex={active ? 0 : -1}
                    busy={assigningId === row.id}
                    aria-label={`Assign ${alertReference(row.id)} to me`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onAssign(row.id);
                    }}
                  >
                    Assign
                  </Button>
                ) : row.assigneeId === user.id ? (
                  "You"
                ) : (
                  (row.assigneeName ?? <span className="text-ink-secondary">Unassigned</span>)
                )}
              </Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
