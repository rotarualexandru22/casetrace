import { sql } from "drizzle-orm";
import { z } from "zod";
import { clampScore, customerFilter, decimal, euros, idList, queryRows } from "../sql-helpers.js";
import { defineRule } from "../types.js";

const paramsSchema = z.object({
  multiplier: z.number().gt(1).max(20).meta({
    title: "Multiple of declared volume",
    unit: "times",
    description: "A month's turnover above this multiple of the declared monthly volume alerts.",
  }),
  minTurnoverEur: z.number().int().min(0).max(10_000_000).meta({
    title: "Smallest monthly turnover",
    unit: "EUR",
    description: "Months below this turnover never alert.",
  }),
  evidenceTransactions: z.number().int().min(1).max(50).meta({
    title: "Evidence transactions",
    unit: "count",
    description: "How many of the month's largest transactions are attached to the alert.",
  }),
});

type Params = z.infer<typeof paramsSchema>;

const row = z.object({
  customer_id: z.coerce.number().int(),
  month: z.coerce.date(),
  turnover: decimal,
  expected: decimal,
  ratio: decimal,
  transaction_count: z.coerce.number().int(),
  first_at: z.coerce.date(),
  last_at: z.coerce.date(),
  transaction_ids: idList,
});

// Monthly turnover (money in plus money out, across all the customer's accounts) far above what the
// customer declared at onboarding. Months are calendar months in UTC.
export const profileDeviationRule = defineRule<Params>({
  code: "PROFILE_DEVIATION",
  name: "Turnover far above the declared profile",
  typology: "profile_deviation",
  severity: "medium",
  description:
    "Monthly turnover several times higher than the expected volume the customer declared, without an explanation on file.",
  paramsSchema,
  defaultParams: { multiplier: 3, minTurnoverEur: 10_000, evidenceTransactions: 10 },
  async detect(db, window, p) {
    const rows = await queryRows(
      db,
      sql`
        WITH monthly AS (
          SELECT a.customer_id,
                 date_trunc('month', t.booked_at, 'UTC') AS month,
                 SUM(t.amount) AS turnover, COUNT(*) AS transaction_count,
                 MIN(t.booked_at) AS first_at, MAX(t.booked_at) AS last_at
          FROM transactions t
          JOIN accounts a ON a.id = t.account_id
          WHERE t.booked_at >= ${window.from}::timestamptz
            AND t.booked_at < ${window.to}::timestamptz
            ${customerFilter(window, sql`a.customer_id`)}
          GROUP BY a.customer_id, date_trunc('month', t.booked_at, 'UTC')
        )
        SELECT m.customer_id, m.month, m.turnover::text AS turnover,
               c.expected_monthly_volume::text AS expected,
               ROUND(m.turnover / c.expected_monthly_volume, 2)::text AS ratio,
               m.transaction_count, m.first_at, m.last_at,
               (SELECT array_agg(x.id ORDER BY x.amount DESC, x.id)
                FROM (SELECT t.id, t.amount FROM transactions t
                      JOIN accounts a ON a.id = t.account_id
                      WHERE a.customer_id = m.customer_id
                        AND t.booked_at >= GREATEST(m.month, ${window.from}::timestamptz)
                        AND t.booked_at < LEAST(date_add(m.month, interval '1 month', 'UTC'), ${window.to}::timestamptz)
                      ORDER BY t.amount DESC, t.id
                      LIMIT ${p.evidenceTransactions}::int) x) AS transaction_ids
        FROM monthly m
        JOIN customers c ON c.id = m.customer_id
        WHERE c.expected_monthly_volume > 0
          AND m.turnover > c.expected_monthly_volume * ${p.multiplier}::numeric
          AND m.turnover >= ${p.minTurnoverEur.toFixed(2)}::numeric
        ORDER BY m.customer_id, m.month
      `,
      row,
    );

    return rows.map((r) => {
      const ratio = Number(r.ratio);
      const month = r.month.toISOString().slice(0, 7);
      return {
        customerId: r.customer_id,
        score: clampScore(45 + 8 * (ratio - p.multiplier)),
        periodStart: r.first_at,
        periodEnd: r.last_at,
        transactionIds: r.transaction_ids,
        dedupeKey: `${r.customer_id}:${month}`,
        summary: `Turnover in ${month} was ${euros(r.turnover)}, ${r.ratio} times the declared monthly volume of ${euros(r.expected)}.`,
        metrics: {
          month,
          turnover: r.turnover,
          expectedMonthlyVolume: r.expected,
          ratio: r.ratio,
          multiplier: p.multiplier,
          transactions: r.transaction_count,
        },
      };
    });
  },
});
