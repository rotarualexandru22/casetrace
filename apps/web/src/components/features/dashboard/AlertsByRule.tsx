import type { RuleAlertFigures } from "@casetrace/shared";
import { STATUS_LABELS, TYPOLOGY_LABELS } from "@/components/features/alerts/labels";
import { formatRate } from "@/components/features/rules/labels";
import { RowTh, Table, Td, Th } from "@/components/ui/Table";
import { BarFigure } from "./BarFigure";
import { CountLink } from "./CountLink";
import { alertsHref } from "./labels";

const STATUS_COLUMNS = [
  { key: "open", status: "open" },
  { key: "inReview", status: "in_review" },
  { key: "clearedFalsePositive", status: "closed_false_positive" },
  { key: "escalated", status: "escalated" },
] as const;

// Alerts per rule by current status, with the share of decided alerts cleared as false positive.
export function AlertsByRule({ rows }: { rows: RuleAlertFigures[] }) {
  const max = Math.max(0, ...rows.map((row) => row.total));
  const sum = (pick: (row: RuleAlertFigures) => number) =>
    rows.reduce((total, row) => total + pick(row), 0);
  const cleared = sum((row) => row.clearedFalsePositive);
  const decided = cleared + sum((row) => row.escalated);

  return (
    <div className="overflow-x-auto">
      <Table aria-label="Alerts per rule">
        <thead>
          <tr>
            <Th>Rule</Th>
            <Th>Typology</Th>
            <Th className="w-64">Alerts</Th>
            {STATUS_COLUMNS.map((column) => (
              <Th key={column.key} className="text-right">
                {STATUS_LABELS[column.status]}
              </Th>
            ))}
            <Th className="text-right">False positive share</Th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((row) => (
            <tr key={row.code} className="hover:bg-band">
              <RowTh>
                <span className="font-mono text-xs font-medium">{row.code}</span>
                <span className="block text-ink-secondary">{row.name}</span>
              </RowTh>
              <Td>{TYPOLOGY_LABELS[row.typology]}</Td>
              <Td>
                <BarFigure value={row.total} max={max}>
                  <CountLink
                    value={row.total}
                    href={alertsHref(row.code, "all")}
                    label={`${row.total} ${row.code} alerts`}
                  />
                </BarFigure>
              </Td>
              {STATUS_COLUMNS.map((column) => (
                <Td key={column.key} className="text-right">
                  <CountLink
                    value={row[column.key]}
                    href={alertsHref(row.code, column.status)}
                    label={`${row[column.key]} ${row.code} alerts ${STATUS_LABELS[column.status]}`}
                  />
                </Td>
              ))}
              <Td className="text-right">{formatRate(row.falsePositiveShare)}</Td>
            </tr>
          ))}
        </tbody>
        <tfoot className="font-semibold tabular-nums">
          <tr>
            <RowTh colSpan={2} strong>
              All rules
            </RowTh>
            <Td>
              <BarFigure value={0} max={max}>
                {sum((row) => row.total)}
              </BarFigure>
            </Td>
            {STATUS_COLUMNS.map((column) => (
              <Td key={column.key} className="text-right">
                {sum((row) => row[column.key])}
              </Td>
            ))}
            <Td className="text-right">{formatRate(decided === 0 ? null : cleared / decided)}</Td>
          </tr>
        </tfoot>
      </Table>
    </div>
  );
}
