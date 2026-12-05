import {
  CONCENTRATION_SHARE,
  type PartyShare,
  type ScopeFigures as Figures,
} from "@casetrace/shared";
import { Badge } from "@/components/ui/Badge";
import { Table, Td, Th } from "@/components/ui/Table";
import { formatMoney } from "@/lib/format";

function Parties({ title, rows }: { title: string; rows: PartyShare[] }) {
  if (!rows.length) return <p className="text-ink-secondary">{title}: none in this period.</p>;
  return (
    <div className="overflow-x-auto">
      <Table>
        <caption className="pb-1 text-left text-xs font-semibold text-ink-secondary">
          {title}
        </caption>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Country</Th>
            <Th className="text-right">Payments</Th>
            <Th className="text-right">Amount</Th>
            <Th className="text-right">Share</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className={row.share >= CONCENTRATION_SHARE ? "bg-ochre-wash" : ""}>
              <Td>{row.name}</Td>
              <Td>{row.country ?? "-"}</Td>
              <Td className="text-right">{row.transactionCount}</Td>
              <Td className="text-right whitespace-nowrap">{formatMoney(row.amount)}</Td>
              <Td className="text-right whitespace-nowrap">
                {row.share >= CONCENTRATION_SHARE ? (
                  <Badge tone="ochre">{row.share}% concentrated</Badge>
                ) : (
                  `${row.share}%`
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

// Money in and out of the review period and where it was concentrated.
export function ScopeFigures({ figures }: { figures: Figures }) {
  return (
    <div className="flex flex-col gap-3">
      <dl className="flex flex-wrap gap-x-8 gap-y-1">
        <div>
          <dt className="text-xs text-ink-secondary">Money in</dt>
          <dd className="font-semibold">
            {formatMoney(figures.moneyIn)} · {figures.countIn} payments
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-secondary">Money out</dt>
          <dd className="font-semibold">
            {formatMoney(figures.moneyOut)} · {figures.countOut} payments
          </dd>
        </div>
      </dl>
      <Parties title="Top senders" rows={figures.topSenders} />
      <Parties title="Top receivers" rows={figures.topReceivers} />
    </div>
  );
}
