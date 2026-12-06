import { sql } from "drizzle-orm";
import { z } from "zod";
import { clampScore, customerFilter, decimal, euros, idList, queryRows } from "../sql-helpers.js";
import { defineRule } from "../types.js";

const paramsSchema = z.object({
  minQuarterlyInflowEur: z.number().int().min(1_000).max(100_000_000).meta({
    title: "Smallest quarterly inflow",
    unit: "EUR",
  }),
  minForeignOutflowShare: z.number().gt(0).max(1).meta({
    title: "Foreign share of outflows",
    unit: "share",
    description: "Share of outgoing money that must go outside the customer's country.",
  }),
  maxOperatingPayments: z.number().int().min(0).max(100).meta({
    title: "Operating payments allowed",
    unit: "count",
    description: "Payroll, utilities and taxes allowed before the company counts as operating.",
  }),
  evidenceTransactions: z.number().int().min(1).max(50).meta({
    title: "Evidence transactions",
    unit: "count",
  }),
});

type Params = z.infer<typeof paramsSchema>;

const row = z.object({
  customer_id: z.coerce.number().int(),
  quarter: z.coerce.date(),
  inflow: decimal,
  outflow: decimal,
  foreign_outflow: decimal,
  operating_payments: z.coerce.number().int(),
  first_at: z.coerce.date(),
  last_at: z.coerce.date(),
  transaction_ids: idList,
});

// A business with high turnover but none of the costs of a real business (salaries, utilities,
// taxes), whose money mostly leaves the country. Evaluated per customer (all accounts) and UTC quarter.
export const shellCompanyRule = defineRule<Params>({
  code: "SHELL_COMPANY",
  name: "Shell company indicators",
  typology: "shell_company",
  severity: "high",
  description:
    "A business account with high turnover but no payroll, utility or tax payments, moving most funds to foreign counterparties.",
  paramsSchema,
  defaultParams: {
    minQuarterlyInflowEur: 100_000,
    minForeignOutflowShare: 0.5,
    maxOperatingPayments: 0,
    evidenceTransactions: 15,
  },
  async detect(db, window, p) {
    const rows = await queryRows(
      db,
      sql`
        WITH quarterly AS (
          SELECT a.customer_id,
                 date_trunc('quarter', t.booked_at, 'UTC') AS quarter,
                 COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'in'), 0) AS inflow,
                 COALESCE(SUM(t.amount) FILTER (WHERE t.direction = 'out'), 0) AS outflow,
                 COALESCE(SUM(t.amount) FILTER (
                   WHERE t.direction = 'out' AND cp.country <> c.country), 0) AS foreign_outflow,
                 COUNT(*) FILTER (
                   WHERE t.direction = 'out'
                     AND cp.type IN ('individual', 'utility_provider', 'tax_authority')) AS operating_payments,
                 MIN(t.booked_at) AS first_at, MAX(t.booked_at) AS last_at
          FROM transactions t
          JOIN accounts a ON a.id = t.account_id
          JOIN customers c ON c.id = a.customer_id
          LEFT JOIN counterparties cp ON cp.id = t.counterparty_id
          WHERE c.type = 'business'
            AND t.booked_at >= ${window.from}::timestamptz
            AND t.booked_at < ${window.to}::timestamptz
            ${customerFilter(window, sql`a.customer_id`)}
          GROUP BY a.customer_id, date_trunc('quarter', t.booked_at, 'UTC')
        )
        SELECT q.customer_id, q.quarter, q.inflow::text AS inflow, q.outflow::text AS outflow,
               q.foreign_outflow::text AS foreign_outflow, q.operating_payments,
               q.first_at, q.last_at,
               (SELECT array_agg(x.id ORDER BY x.amount DESC, x.id)
                FROM (SELECT t.id, t.amount FROM transactions t
                      JOIN accounts a ON a.id = t.account_id
                      WHERE a.customer_id = q.customer_id
                        AND t.booked_at >= GREATEST(q.quarter, ${window.from}::timestamptz)
                        AND t.booked_at < LEAST(date_add(q.quarter, interval '3 months', 'UTC'), ${window.to}::timestamptz)
                      ORDER BY t.amount DESC, t.id
                      LIMIT ${p.evidenceTransactions}::int) x) AS transaction_ids
        FROM quarterly q
        WHERE q.inflow >= ${p.minQuarterlyInflowEur.toFixed(2)}::numeric
          AND q.operating_payments <= ${p.maxOperatingPayments}::int
          AND q.outflow > 0
          AND q.foreign_outflow >= q.outflow * ${p.minForeignOutflowShare}::numeric
        ORDER BY q.customer_id, q.quarter
      `,
      row,
    );

    return rows.map((r) => {
      const quarter = `${r.quarter.getUTCFullYear()}-Q${Math.floor(r.quarter.getUTCMonth() / 3) + 1}`;
      const foreignShare = Number(r.foreign_outflow) / Number(r.outflow);
      return {
        customerId: r.customer_id,
        score: clampScore(60 + 30 * foreignShare),
        periodStart: r.first_at,
        periodEnd: r.last_at,
        transactionIds: r.transaction_ids,
        dedupeKey: `${r.customer_id}:${quarter}`,
        summary: `In ${quarter} the company received ${euros(r.inflow)} but made no payroll, utility or tax payments; ${Math.round(foreignShare * 100)}% of outgoing money (${euros(r.foreign_outflow)}) went abroad.`,
        metrics: {
          quarter,
          inflow: r.inflow,
          outflow: r.outflow,
          foreignOutflow: r.foreign_outflow,
          operatingPayments: r.operating_payments,
        },
      };
    });
  },
});
