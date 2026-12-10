import type { CaseAgeRow } from "@casetrace/shared";
import { PRIORITY_LABELS } from "@/components/features/cases/labels";
import { RowTh, Table, Td, Th } from "@/components/ui/Table";
import { BarFigure } from "./BarFigure";
import { AGE_BAND_LABELS } from "./labels";

const PRIORITIES = ["high", "medium", "low"] as const;

// Open cases by age band and priority; says so plainly when no case is open.
export function CaseAgeing({ rows }: { rows: CaseAgeRow[] }) {
  const max = Math.max(0, ...rows.map((row) => row.total));
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  if (total === 0) return <p className="py-2">No case is open at the moment.</p>;

  return (
    <div className="overflow-x-auto">
      <Table aria-label="Case ageing">
        <thead>
          <tr>
            <Th>Days since opening</Th>
            {PRIORITIES.map((priority) => (
              <Th key={priority} className="text-right">
                {PRIORITY_LABELS[priority]}
              </Th>
            ))}
            <Th className="w-64">Open cases</Th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((row) => (
            <tr key={row.band} className="hover:bg-band">
              <RowTh>{AGE_BAND_LABELS[row.band]}</RowTh>
              {PRIORITIES.map((priority) => (
                <Td key={priority} className="text-right">
                  {row[priority]}
                </Td>
              ))}
              <Td>
                <BarFigure value={row.total} max={max}>
                  {row.total}
                </BarFigure>
              </Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="font-semibold tabular-nums">
          <tr>
            <RowTh strong>All open cases</RowTh>
            {PRIORITIES.map((priority) => (
              <Td key={priority} className="text-right">
                {rows.reduce((sum, row) => sum + row[priority], 0)}
              </Td>
            ))}
            <Td>
              <BarFigure value={0} max={max}>
                {total}
              </BarFigure>
            </Td>
          </tr>
        </tfoot>
      </Table>
    </div>
  );
}
