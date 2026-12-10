import type { SarSummary } from "@casetrace/shared";
import Link from "next/link";
import { PriorityBadge } from "@/components/features/cases/CaseBadges";
import { Table, Td, Th } from "@/components/ui/Table";
import { formatDate } from "@/lib/format";
import { SAR_SOURCE_LABELS, SAR_STATUS_LABELS, sarReference } from "./labels";

export function SarTable({ rows }: { rows: SarSummary[] }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th className="pl-6">SAR</Th>
          <Th>Customer</Th>
          <Th>Summary</Th>
          <Th>From</Th>
          <Th>State</Th>
          <Th>Priority</Th>
          <Th>Filed</Th>
          <Th>Assigned to</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className="hover:bg-band">
            <Td className="pl-6 whitespace-nowrap">
              <Link href={`/sars/${row.id}`} className="font-mono text-xs font-medium underline">
                {sarReference(row.id)}
              </Link>
            </Td>
            <Td>{row.customer.name}</Td>
            <Td className="max-w-md">
              <span className="line-clamp-2">{row.summary || "No summary yet"}</span>
            </Td>
            <Td className="whitespace-nowrap">{SAR_SOURCE_LABELS[row.source]}</Td>
            <Td className="whitespace-nowrap">{SAR_STATUS_LABELS[row.status]}</Td>
            <Td>
              <PriorityBadge priority={row.priority} />
            </Td>
            <Td className="whitespace-nowrap">
              {row.submittedAt ? formatDate(row.submittedAt) : "Not filed"}
            </Td>
            <Td className="whitespace-nowrap">{row.assigneeName ?? "Nobody"}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
