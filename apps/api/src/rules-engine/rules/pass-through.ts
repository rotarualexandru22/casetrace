import { sql } from "drizzle-orm";
import { z } from "zod";
import { clampScore, customerFilter, decimal, euros, idList, queryRows } from "../sql-helpers.js";
import { defineRule } from "../types.js";

const paramsSchema = z.object({
  minInflowEur: z.number().positive(),
  // Share of the inflow that must leave the account again within the window.
  minOutflowRatio: z.number().gt(0).max(1),
  windowHours: z.number().int().min(1).max(168),
  // How many pass-through events in one calendar month raise an alert.
  minEventsPerMonth: z.number().int().min(1),
  customerTypes: z.array(z.enum(["individual", "business"])).min(1),
});

type Params = z.infer<typeof paramsSchema>;

const row = z.object({
  customer_id: z.coerce.number().int(),
  month: z.coerce.date(),
  events: z.coerce.number().int(),
  inflow_total: decimal,
  outflow_total: decimal,
  first_at: z.coerce.date(),
  last_at: z.coerce.date(),
  transaction_ids: idList,
});

// Money that arrives and almost all leaves again within hours: the account is used as a conduit.
// Each inflow is matched with the outflows that follow it (a lateral self-join), then events are
// counted per customer and calendar month.
export const passThroughRule = defineRule<Params>({
  code: "PASS_THROUGH",
  name: "Rapid pass-through of funds",
  typology: "pass_through",
  severity: "high",
  description:
    "Incoming funds followed within hours by outgoing payments of most of the amount, typical of money mule accounts.",
  paramsSchema,
  defaultParams: {
    minInflowEur: 2_000,
    minOutflowRatio: 0.8,
    windowHours: 24,
    minEventsPerMonth: 2,
    customerTypes: ["individual"],
  },
  async detect(db, window, p) {
    const rows = await queryRows(
      db,
      sql`
        WITH inflows AS (
          SELECT t.id, t.account_id, a.customer_id, t.amount, t.booked_at
          FROM transactions t
          JOIN accounts a ON a.id = t.account_id
          JOIN customers c ON c.id = a.customer_id
          WHERE t.direction = 'in'
            AND t.channel IN ('transfer', 'p2p')
            AND t.amount >= ${p.minInflowEur.toFixed(2)}::numeric
            AND c.type::text IN ${p.customerTypes}
            AND t.booked_at >= ${window.from}::timestamptz
            AND t.booked_at < ${window.to}::timestamptz
            ${customerFilter(window, sql`a.customer_id`)}
        ),
        events AS (
          SELECT i.customer_id, i.id AS inflow_id, i.amount, i.booked_at, f.out_total, f.out_ids
          FROM inflows i
          CROSS JOIN LATERAL (
            SELECT SUM(o.amount) AS out_total, array_agg(o.id ORDER BY o.booked_at, o.id) AS out_ids
            FROM transactions o
            WHERE o.account_id = i.account_id
              AND o.direction = 'out'
              AND o.booked_at > i.booked_at
              AND o.booked_at <= i.booked_at + make_interval(hours => ${p.windowHours}::int)
          ) f
          WHERE f.out_total >= i.amount * ${p.minOutflowRatio}::numeric
        ),
        monthly AS (
          SELECT customer_id,
                 date_trunc('month', booked_at, 'UTC') AS month,
                 COUNT(*) AS events,
                 SUM(amount) AS inflow_total,
                 SUM(out_total) AS outflow_total,
                 MIN(booked_at) AS first_at,
                 MAX(booked_at) AS last_at
          FROM events
          GROUP BY customer_id, date_trunc('month', booked_at, 'UTC')
          HAVING COUNT(*) >= ${p.minEventsPerMonth}::int
        )
        -- Transaction ids are collected separately so unnesting cannot inflate the counts above.
        SELECT m.customer_id, m.month, m.events,
               m.inflow_total::text AS inflow_total,
               m.outflow_total::text AS outflow_total,
               m.first_at, m.last_at,
               (SELECT array_agg(DISTINCT x.id ORDER BY x.id)
                FROM events e
                CROSS JOIN LATERAL unnest(array_prepend(e.inflow_id, e.out_ids)) AS x(id)
                WHERE e.customer_id = m.customer_id
                  AND date_trunc('month', e.booked_at, 'UTC') = m.month) AS transaction_ids
        FROM monthly m
        ORDER BY m.customer_id, m.month
      `,
      row,
    );

    return rows.map((r) => ({
      customerId: r.customer_id,
      score: clampScore(55 + 10 * r.events),
      periodStart: r.first_at,
      periodEnd: r.last_at,
      transactionIds: r.transaction_ids,
      dedupeKey: `${r.customer_id}:${r.month.toISOString().slice(0, 7)}`,
      summary: `${r.events} inflows of ${euros(p.minInflowEur.toFixed(2))} or more were mostly paid out again within ${p.windowHours} hours (in ${euros(r.inflow_total)}, out ${euros(r.outflow_total)}).`,
      metrics: {
        events: r.events,
        inflowTotal: r.inflow_total,
        outflowTotal: r.outflow_total,
        minOutflowRatio: p.minOutflowRatio,
        windowHours: p.windowHours,
      },
    }));
  },
});
