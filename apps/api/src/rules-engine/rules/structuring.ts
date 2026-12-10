import { sql } from "drizzle-orm";
import { z } from "zod";
import { clampScore, customerFilter, decimal, euros, idList, queryRows } from "../sql-helpers.js";
import { defineRule } from "../types.js";

const paramsSchema = z.object({
  thresholdEur: z.number().int().min(1_000).max(100_000).meta({
    title: "Reporting threshold",
    unit: "EUR",
    description: "Deposits at or above this amount are not structuring candidates.",
  }),
  lowerBoundRatio: z.number().min(0.5).lt(1).meta({
    title: "Lowest amount counted",
    unit: "share",
    description: "Share of the threshold: 0.9 counts deposits from €9,000 when it is €10,000.",
  }),
  minDeposits: z.number().int().min(2).max(20).meta({
    title: "Deposits needed",
    unit: "count",
    description: "Deposits in the band within the window that raise an alert.",
  }),
  windowDays: z.number().int().min(1).max(31).meta({ title: "Window", unit: "days" }),
  channels: z
    .array(z.enum(["cash", "transfer", "p2p"]))
    .min(1)
    .meta({ title: "Channels", description: "Deposit channels that count." }),
});

type Params = z.infer<typeof paramsSchema>;

const row = z.object({
  customer_id: z.coerce.number().int(),
  first_at: z.coerce.date(),
  last_at: z.coerce.date(),
  deposits: z.coerce.number().int(),
  max_in_window: z.coerce.number().int(),
  total: decimal,
  transaction_ids: idList,
});

// Several deposits just below the threshold within a few days. Deposits closer together than
// the window are grouped into one episode, so one burst gives one alert.
export const structuringRule = defineRule<Params>({
  code: "STRUCTURING",
  name: "Structuring below the reporting threshold",
  typology: "structuring",
  severity: "high",
  description:
    "Several deposits just below the cash reporting threshold within a short period, suggesting an attempt to avoid reporting.",
  paramsSchema,
  defaultParams: {
    thresholdEur: 10_000,
    lowerBoundRatio: 0.9,
    minDeposits: 3,
    windowDays: 7,
    channels: ["cash"],
  },
  async detect(db, window, p) {
    const windowHours = p.windowDays * 24;
    const lower = (p.thresholdEur * p.lowerBoundRatio).toFixed(2);
    const threshold = p.thresholdEur.toFixed(2);
    const rows = await queryRows(
      db,
      sql`
        WITH candidates AS (
          SELECT t.id, a.customer_id, t.booked_at, t.amount
          FROM transactions t
          JOIN accounts a ON a.id = t.account_id
          WHERE t.direction = 'in'
            AND t.channel::text IN ${p.channels}
            AND t.amount >= ${lower}::numeric
            AND t.amount < ${threshold}::numeric
            AND t.booked_at >= ${window.from}::timestamptz - make_interval(hours => ${windowHours}::int)
            AND t.booked_at < ${window.to}::timestamptz
            ${customerFilter(window, sql`a.customer_id`)}
        ),
        counted AS (
          SELECT c.*,
                 COUNT(*) OVER (
                   PARTITION BY c.customer_id ORDER BY c.booked_at
                   RANGE BETWEEN CURRENT ROW AND make_interval(hours => ${windowHours}::int) FOLLOWING
                 ) AS in_window,
                 CASE WHEN c.booked_at - LAG(c.booked_at) OVER (PARTITION BY c.customer_id ORDER BY c.booked_at, c.id)
                           <= make_interval(hours => ${windowHours}::int)
                      THEN 0 ELSE 1 END AS starts_episode
          FROM candidates c
        ),
        episodes AS (
          SELECT *, SUM(starts_episode) OVER (PARTITION BY customer_id ORDER BY booked_at, id) AS episode
          FROM counted
        )
        SELECT customer_id,
               MIN(booked_at) AS first_at,
               MAX(booked_at) AS last_at,
               COUNT(*) AS deposits,
               MAX(in_window) AS max_in_window,
               SUM(amount)::text AS total,
               array_agg(id ORDER BY booked_at, id) AS transaction_ids
        FROM episodes
        GROUP BY customer_id, episode
        HAVING MAX(in_window) >= ${p.minDeposits}::int
           AND MAX(booked_at) >= ${window.from}::timestamptz
        ORDER BY customer_id, first_at
      `,
      row,
    );

    return rows.map((r) => {
      const days = Math.max(
        1,
        Math.ceil((r.last_at.getTime() - r.first_at.getTime()) / 86_400_000),
      );
      return {
        customerId: r.customer_id,
        score: clampScore(60 + 10 * (r.max_in_window - p.minDeposits) + (r.deposits > 5 ? 10 : 0)),
        periodStart: r.first_at,
        periodEnd: r.last_at,
        transactionIds: r.transaction_ids,
        dedupeKey: `${r.customer_id}:${r.transaction_ids[0] ?? 0}`,
        summary: `${r.deposits} deposits between ${euros(lower)} and ${euros(threshold)} within ${days} day(s), total ${euros(r.total)}.`,
        metrics: {
          deposits: r.deposits,
          maxDepositsWithinWindow: r.max_in_window,
          total: r.total,
          thresholdEur: threshold,
          lowerBoundEur: lower,
          windowDays: p.windowDays,
        },
      };
    });
  },
});
