import type { ScopeFigures } from "@casetrace/shared";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx } from "../../db/client.js";
import { decimal, queryRows } from "../../rules-engine/sql-helpers.js";

const TOP_PARTIES = 5;

const partyRow = z.object({
  direction: z.enum(["in", "out"]),
  name: z.string(),
  country: z.string().nullable(),
  amount: decimal,
  transaction_count: z.coerce.number().int(),
  share: z.coerce.number(),
  direction_total: decimal,
  direction_count: z.coerce.number().int(),
});

// Money moved in the period, with the largest senders and receivers and their share of it.
export async function selectScopeFigures(
  db: DbOrTx,
  customerId: number,
  period: { from: Date; to: Date },
): Promise<ScopeFigures> {
  const rows = await queryRows(
    db,
    sql`
      WITH moved AS (
        SELECT t.direction, t.counterparty_id, cp.name, cp.country,
               SUM(t.amount) AS amount, COUNT(*) AS transaction_count
        FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        LEFT JOIN counterparties cp ON cp.id = t.counterparty_id
        WHERE a.customer_id = ${customerId}
          AND t.booked_at >= ${period.from}::timestamptz
          AND t.booked_at < ${period.to}::timestamptz
        GROUP BY t.direction, t.counterparty_id, cp.name, cp.country
      ),
      ranked AS (
        SELECT *,
               SUM(amount) OVER (PARTITION BY direction) AS direction_total,
               SUM(transaction_count) OVER (PARTITION BY direction) AS direction_count,
               ROW_NUMBER() OVER (PARTITION BY direction ORDER BY amount DESC, counterparty_id) AS position
        FROM moved
      )
      SELECT direction, COALESCE(name, 'Cash') AS name, country, amount::text AS amount,
             transaction_count, ROUND(amount * 100 / direction_total, 1) AS share,
             direction_total::text AS direction_total, direction_count
      FROM ranked
      WHERE position <= ${TOP_PARTIES}
      ORDER BY direction, position
    `,
    partyRow,
  );

  const side = (direction: "in" | "out") => {
    const parties = rows.filter((row) => row.direction === direction);
    return {
      total: parties[0]?.direction_total ?? "0.00",
      count: parties[0]?.direction_count ?? 0,
      top: parties.map((row) => ({
        name: row.name,
        country: row.country,
        amount: row.amount,
        transactionCount: row.transaction_count,
        share: row.share,
      })),
    };
  };
  const incoming = side("in");
  const outgoing = side("out");
  return {
    moneyIn: incoming.total,
    moneyOut: outgoing.total,
    countIn: incoming.count,
    countOut: outgoing.count,
    topSenders: incoming.top,
    topReceivers: outgoing.top,
  };
}
