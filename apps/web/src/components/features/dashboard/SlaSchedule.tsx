import type { SlaRow } from "@casetrace/shared";
import { PRIORITY_LABELS } from "@/components/features/cases/labels";
import { RowTh, Table, Td, Th } from "@/components/ui/Table";
import { CountLink } from "./CountLink";
import { pastDueHref } from "./labels";

// Due dates kept and missed per priority, for open and for closed cases.
export function SlaSchedule({ rows }: { rows: SlaRow[] }) {
  const sum = (pick: (row: SlaRow) => number) => rows.reduce((total, row) => total + pick(row), 0);
  if (sum((row) => row.open + row.closed) === 0) {
    return <p className="py-2">No case has been opened yet.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <Table aria-label="Due dates">
        <thead>
          <tr>
            <Th>Priority</Th>
            <Th className="text-right">Open</Th>
            <Th className="text-right">Open past due</Th>
            <Th className="text-right">Closed</Th>
            <Th className="text-right">Closed after due date</Th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((row) => (
            <tr key={row.priority} className="hover:bg-band">
              <RowTh>{PRIORITY_LABELS[row.priority]}</RowTh>
              <Td className="text-right">{row.open}</Td>
              <Td className="text-right">
                <CountLink
                  value={row.openPastDue}
                  href={pastDueHref(row.priority)}
                  label={`${row.openPastDue} ${PRIORITY_LABELS[row.priority].toLowerCase()} priority cases past due`}
                />
              </Td>
              <Td className="text-right">{row.closed}</Td>
              <Td className="text-right">{row.closedLate}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="font-semibold tabular-nums">
          <tr>
            <RowTh strong>All priorities</RowTh>
            <Td className="text-right">{sum((row) => row.open)}</Td>
            <Td className="text-right">{sum((row) => row.openPastDue)}</Td>
            <Td className="text-right">{sum((row) => row.closed)}</Td>
            <Td className="text-right">{sum((row) => row.closedLate)}</Td>
          </tr>
        </tfoot>
      </Table>
    </div>
  );
}
