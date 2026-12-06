import { sql } from "drizzle-orm";
import { z } from "zod";
import { clampScore, customerFilter, decimal, euros, idList, queryRows } from "../sql-helpers.js";
import { defineRule } from "../types.js";

const paramsSchema = z.object({
  minDistinctSenders: z.number().int().min(2).max(100).meta({
    title: "Distinct senders needed",
    unit: "count",
    description: "Different senders within the window that raise an alert.",
  }),
  windowDays: z.number().int().min(1).max(31).meta({ title: "Window", unit: "days" }),
  senderTypes: z
    .array(z.enum(["individual", "business"]))
    .min(1)
    .meta({
      title: "Sender types",
      description: "Senders that count; businesses paying invoices are normal.",
    }),
});

type Params = z.infer<typeof paramsSchema>;

const row = z.object({
  customer_id: z.coerce.number().int(),
  peak_senders: z.coerce.number().int(),
  payments: z.coerce.number().int(),
  senders: z.coerce.number().int(),
  total: decimal,
  first_at: z.coerce.date(),
  last_at: z.coerce.date(),
  transaction_ids: idList,
});

// Many unrelated senders paying into one account within a short period. For every inflow we count
// the distinct senders in the following window; busy stretches are merged into one episode.
export const funnelRule = defineRule<Params>({
  code: "FUNNEL",
  name: "Many-to-one funnel account",
  typology: "funnel",
  severity: "high",
  description:
    "Many unrelated private senders paying into one account within a short period, typical of funnel and collection accounts.",
  paramsSchema,
  defaultParams: { minDistinctSenders: 10, windowDays: 14, senderTypes: ["individual"] },
  async detect(db, window, p) {
    const windowHours = p.windowDays * 24;
    const rows = await queryRows(
      db,
      sql`
        WITH inflows AS (
          SELECT t.id, a.customer_id, t.counterparty_id, t.amount, t.booked_at
          FROM transactions t
          JOIN accounts a ON a.id = t.account_id
          JOIN counterparties cp ON cp.id = t.counterparty_id
          WHERE t.direction = 'in'
            AND t.channel IN ('transfer', 'p2p')
            AND cp.type::text IN ${p.senderTypes}
            AND t.booked_at >= ${window.from}::timestamptz - make_interval(hours => ${windowHours}::int)
            AND t.booked_at < ${window.to}::timestamptz
            ${customerFilter(window, sql`a.customer_id`)}
        ),
        hot AS (
          SELECT i.customer_id, i.id, i.booked_at,
                 (SELECT COUNT(DISTINCT j.counterparty_id)
                  FROM inflows j
                  WHERE j.customer_id = i.customer_id
                    AND j.booked_at >= i.booked_at
                    AND j.booked_at < i.booked_at + make_interval(hours => ${windowHours}::int)) AS senders_ahead
          FROM inflows i
        ),
        marked AS (
          SELECT h.*,
                 CASE WHEN h.booked_at - LAG(h.booked_at) OVER (PARTITION BY h.customer_id ORDER BY h.booked_at, h.id)
                           <= make_interval(hours => ${windowHours}::int)
                      THEN 0 ELSE 1 END AS starts_episode
          FROM hot h
          WHERE h.senders_ahead >= ${p.minDistinctSenders}::int
        ),
        spans AS (
          SELECT customer_id, MIN(booked_at) AS start_at,
                 MAX(booked_at) + make_interval(hours => ${windowHours}::int) AS end_at,
                 MAX(senders_ahead) AS peak_senders
          FROM (SELECT *, SUM(starts_episode) OVER (PARTITION BY customer_id ORDER BY booked_at, id) AS episode
                FROM marked) e
          GROUP BY customer_id, episode
        )
        SELECT s.customer_id, s.peak_senders, x.payments, x.senders, x.total::text AS total,
               x.first_at, x.last_at, x.transaction_ids
        FROM spans s
        CROSS JOIN LATERAL (
          SELECT COUNT(*) AS payments, COUNT(DISTINCT i.counterparty_id) AS senders, SUM(i.amount) AS total,
                 MIN(i.booked_at) AS first_at, MAX(i.booked_at) AS last_at,
                 array_agg(i.id ORDER BY i.booked_at, i.id) AS transaction_ids
          FROM inflows i
          WHERE i.customer_id = s.customer_id AND i.booked_at >= s.start_at AND i.booked_at < s.end_at
        ) x
        WHERE x.last_at >= ${window.from}::timestamptz
        ORDER BY s.customer_id, x.first_at
      `,
      row,
    );

    return rows.map((r) => ({
      customerId: r.customer_id,
      score: clampScore(70 + 2 * (r.peak_senders - p.minDistinctSenders)),
      periodStart: r.first_at,
      periodEnd: r.last_at,
      transactionIds: r.transaction_ids,
      dedupeKey: `${r.customer_id}:${r.transaction_ids[0] ?? 0}`,
      summary: `${r.senders} different senders made ${r.payments} payments into the account (up to ${r.peak_senders} within ${p.windowDays} days), total ${euros(r.total)}.`,
      metrics: {
        distinctSenders: r.senders,
        peakSendersWithinWindow: r.peak_senders,
        payments: r.payments,
        total: r.total,
        windowDays: p.windowDays,
      },
    }));
  },
});
