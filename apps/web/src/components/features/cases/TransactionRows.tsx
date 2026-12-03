import type { CaseTransaction, Transaction } from "@casetrace/shared";
import { CHANNEL_LABELS } from "@/components/features/alerts/labels";
import { Table, Td, Th } from "@/components/ui/Table";
import { alertReference, formatDateTime, formatMoney } from "@/lib/format";

type Row = Transaction & Partial<Pick<CaseTransaction, "alertIds">>;

// A plain transaction schedule; flagged rows are tinted and name the alerts in words.
export function TransactionRows({ rows }: { rows: Row[] }) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <thead>
          <tr>
            <Th>Booked (UTC)</Th>
            <Th>Counterparty and reference</Th>
            <Th>Channel</Th>
            <Th className="text-right">Amount</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((tx) => (
            <tr key={tx.id} className={tx.alertIds?.length ? "bg-ochre-wash" : undefined}>
              <Td className="whitespace-nowrap">{formatDateTime(tx.bookedAt)}</Td>
              <Td className="w-full">
                <div>
                  {tx.counterparty
                    ? `${tx.counterparty.name}, ${tx.counterparty.country}`
                    : "No counterparty"}
                </div>
                <div className="text-xs text-ink-secondary">
                  {tx.reference}
                  {Boolean(tx.alertIds?.length) && (
                    <span className="font-semibold text-ink">
                      {" "}
                      · Flagged by {tx.alertIds?.map(alertReference).join(", ")}
                    </span>
                  )}
                </div>
              </Td>
              <Td className="whitespace-nowrap">{CHANNEL_LABELS[tx.channel]}</Td>
              <Td className="text-right whitespace-nowrap">
                {tx.direction === "out" ? "−" : "+"}
                {formatMoney(tx.amount, tx.currency)}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
