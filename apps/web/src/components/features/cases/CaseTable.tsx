import type { CaseSummary } from "@casetrace/shared";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Table, Td, Th } from "@/components/ui/Table";
import { formatDate } from "@/lib/format";
import { PriorityBadge, RfiBadge, SlaBadge } from "./CaseBadges";
import { CASE_STATUS_LABELS, caseReference } from "./labels";

export function CaseTable({ rows, now }: { rows: CaseSummary[]; now: number }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th className="pl-6">Case</Th>
          <Th>Customer</Th>
          <Th>State</Th>
          <Th>Priority</Th>
          <Th>SLA</Th>
          <Th className="text-right">Days open</Th>
          <Th className="text-right">Alerts</Th>
          <Th>Owner</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className="hover:bg-band">
            <Td className="pl-6 whitespace-nowrap">
              <Link href={`/cases/${row.id}`} className="font-mono text-xs font-medium underline">
                {caseReference(row.id, row.originAlertId)}
              </Link>
            </Td>
            <Td>{row.customer.name}</Td>
            <Td>
              <span className="flex flex-wrap items-center gap-1">
                {CASE_STATUS_LABELS[row.status]}
                {row.rfiStage && <RfiBadge stage={row.rfiStage} />}
                {row.returned && <Badge tone="red">Returned by QA</Badge>}
              </span>
            </Td>
            <Td>
              <PriorityBadge priority={row.priority} />
            </Td>
            <Td className="whitespace-nowrap">
              <span className="flex flex-wrap items-center gap-1">
                <SlaBadge item={row} now={now} />
                <span className="text-xs text-ink-secondary">{formatDate(row.slaDueAt)}</span>
              </span>
            </Td>
            <Td className="text-right">{row.daysOpen}</Td>
            <Td className="text-right whitespace-nowrap">
              {row.alertCount}
              {row.alertCount > 0 && (
                <span className="text-ink-secondary"> · top {row.highestScore}</span>
              )}
            </Td>
            <Td className="whitespace-nowrap">{row.assigneeName}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
