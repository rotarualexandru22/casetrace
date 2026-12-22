"use client";

import type { Transaction } from "@casetrace/shared";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Table, Td, Th } from "@/components/ui/Table";
import { formatDateTime, formatMoney, sumAmounts } from "@/lib/format";
import type { Grouping, Schedule } from "./evidence";
import { CHANNEL_LABELS } from "./labels";
import { TestKey } from "./TestKey";

// Rows beyond this scroll inside the schedule, under its sticky header.
const SCROLL_AFTER_ROWS = 20;

// Underlines the words in a reference that made the rule count it.
function Reference({ text, keywords }: { text: string; keywords?: string[] | undefined }) {
  if (!keywords?.length) return <>{text}</>;
  const escaped = keywords.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`\\b(${escaped.join("|")})\\b`, "i"));
  return (
    <>
      {parts.map((part, index) =>
        index % 2 ? (
          <mark key={index} className="bg-ochre-wash font-semibold text-ink underline">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

function counterpartyText(tx: Transaction): string {
  if (tx.counterparty) return `${tx.counterparty.name}, ${tx.counterparty.country}`;
  return tx.channel === "cash" ? "Cash (no counterparty)" : "No counterparty";
}

// Splits rows into groups, keeping the order of first appearance.
function groupRows(rows: Transaction[], grouping?: Grouping) {
  const groups = new Map<string, { key: string; name: string; rows: Transaction[] }>();
  for (const row of rows) {
    const name = grouping?.groupOf(row) ?? "";
    const key = grouping?.keyOf?.(row) ?? name;
    const group = groups.get(key) ?? { key, name, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  return [...groups.values()];
}

// A group's sum; money in and out are shown apart when a group holds both.
function groupAmount(rows: Transaction[]): string {
  const sum = (list: Transaction[]) =>
    formatMoney(sumAmounts(list.map((tx) => tx.amount)), rows[0]?.currency);
  const incoming = rows.filter((tx) => tx.direction === "in");
  const outgoing = rows.filter((tx) => tx.direction === "out");
  if (!incoming.length || !outgoing.length) return sum(rows);
  return `In ${sum(incoming)} · Out ${sum(outgoing)}`;
}

export function TransactionSchedule({ schedule }: { schedule: Schedule }) {
  const [groupingId, setGroupingId] = useState(schedule.groupings?.[0]?.id);
  const grouping = schedule.groupings?.find((item) => item.id === groupingId);
  const columns = schedule.extra ? 4 : 3;
  const long = schedule.rows.length > SCROLL_AFTER_ROWS;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold">
          {schedule.title} <span className="text-ink-secondary">({schedule.rows.length})</span>
        </h4>
        {(schedule.groupings?.length ?? 0) > 1 && (
          <div role="group" aria-label="Group rows" className="flex gap-1">
            {schedule.groupings?.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={item.id === groupingId ? "secondary" : "ghost"}
                aria-pressed={item.id === groupingId}
                onClick={() => setGroupingId(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        )}
      </div>
      <div
        className={long ? "max-h-96 overflow-auto" : "overflow-x-auto"}
        {...(long && { tabIndex: 0, role: "region", "aria-label": schedule.title })}
      >
        <Table>
          <thead>
            <tr>
              <Th>Booked (UTC) and counterparty</Th>
              {schedule.extra && <Th className="text-right">{schedule.extra.header}</Th>}
              <Th className="text-right">Amount</Th>
              <Th>
                <span className="sr-only">Tests</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {groupRows(schedule.rows, grouping).map(({ key, name, rows }) => (
              <Fragment key={key}>
                {name && (
                  <tr className="bg-band">
                    <th
                      scope="colgroup"
                      colSpan={columns - 2}
                      className="border-b border-rule-hair px-2 py-1 font-semibold"
                    >
                      {name} <span className="text-ink-secondary">({rows.length})</span>
                    </th>
                    <td className="border-b border-rule-hair px-2 py-1 text-right font-semibold whitespace-nowrap">
                      {groupAmount(rows)}
                    </td>
                    <td className="border-b border-rule-hair" />
                  </tr>
                )}
                {rows.map((tx) => (
                  <tr key={tx.id}>
                    <Td className="w-full max-w-0">
                      <div className="truncate">
                        <span className="whitespace-nowrap">{formatDateTime(tx.bookedAt)}</span>
                        <span className="text-ink-secondary"> · {counterpartyText(tx)}</span>
                      </div>
                      <div className="truncate text-xs text-ink-secondary" title={tx.reference}>
                        {tx.direction === "in" ? "In" : "Out"} · {CHANNEL_LABELS[tx.channel]} ·{" "}
                        <Reference text={tx.reference} keywords={schedule.keywords} />
                      </div>
                    </Td>
                    {schedule.extra && (
                      <Td className="text-right whitespace-nowrap">
                        {schedule.extra.valueFor(tx)}
                      </Td>
                    )}
                    <Td className="text-right whitespace-nowrap">
                      {tx.direction === "out" ? "−" : "+"}
                      {formatMoney(tx.amount, tx.currency)}
                    </Td>
                    <Td>
                      <span className="flex justify-end gap-0.5">
                        {schedule.keysFor(tx).map((key) => (
                          <TestKey key={key} letter={key} />
                        ))}
                      </span>
                    </Td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
          {schedule.totals.length > 0 && (
            <tfoot className="border-t-[3px] border-double border-rule-control">
              {schedule.totals.map((line) => (
                <tr key={line.label}>
                  <th scope="row" colSpan={columns - 2} className="px-2 py-1 font-semibold">
                    {line.label}
                  </th>
                  <td className="px-2 py-1 text-right font-semibold whitespace-nowrap">
                    {formatMoney(line.amount, schedule.rows[0]?.currency)}
                  </td>
                  <td />
                </tr>
              ))}
            </tfoot>
          )}
        </Table>
      </div>
    </div>
  );
}
