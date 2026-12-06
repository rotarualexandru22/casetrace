import { sql } from "drizzle-orm";
import { z } from "zod";
import { clampScore, customerFilter, decimal, euros, idList, queryRows } from "../sql-helpers.js";
import { defineRule } from "../types.js";

const paramsSchema = z.object({
  minInflowEur: z.number().int().min(100).max(1_000_000).meta({
    title: "Smallest inflow",
    unit: "EUR",
    description: "Inflows below this amount are not checked.",
  }),
  minOutflowRatio: z.number().min(0.5).max(1).meta({
    title: "Share passed on",
    unit: "share",
    description: "Share of the inflow that must leave the account again within the window.",
  }),
  windowHours: z.number().int().min(1).max(168).meta({ title: "Pass-on window", unit: "hours" }),
  minEvents: z.number().int().min(1).max(20).meta({
    title: "Events needed",
    unit: "count",
    description: "Pass-through events within the event window that raise an alert.",
  }),
  eventWindowDays: z.number().int().min(1).max(366).meta({ title: "Event window", unit: "days" }),
  customerTypes: z
    .array(z.enum(["individual", "business"]))
    .min(1)
    .meta({ title: "Customer types", description: "Customers the rule checks." }),
});

type Params = z.infer<typeof paramsSchema>;

const row = z.object({
  customer_id: z.coerce.number().int(),
  events: z.coerce.number().int(),
  peak_events: z.coerce.number().int(),
  inflow_total: decimal,
  outflow_total: decimal,
  first_at: z.coerce.date(),
  last_at: z.coerce.date(),
  transaction_ids: idList,
});

// Money that arrives and almost all leaves again within hours: the account is used as a conduit.
// Each qualifying inflow claims only the outflows before the next qualifying inflow, so one
// outflow can never justify two events. Repeated events within a rolling window raise an alert;
// events closer together than that window are grouped into one episode.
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
    minEvents: 2,
    eventWindowDays: 90,
    customerTypes: ["individual"],
  },
  async detect(db, window, p) {
    const eventWindowHours = p.eventWindowDays * 24;
    const rows = await queryRows(
      db,
      sql`
        WITH inflows AS (
          SELECT t.id, t.account_id, a.customer_id, t.amount, t.booked_at,
                 LEAD(t.booked_at) OVER (PARTITION BY t.account_id ORDER BY t.booked_at, t.id) AS next_inflow_at
          FROM transactions t
          JOIN accounts a ON a.id = t.account_id
          JOIN customers c ON c.id = a.customer_id
          WHERE t.direction = 'in'
            AND t.channel IN ('transfer', 'p2p')
            AND t.amount >= ${p.minInflowEur.toFixed(2)}::numeric
            AND c.type::text IN ${p.customerTypes}
            AND t.booked_at >= ${window.from}::timestamptz - make_interval(hours => ${eventWindowHours}::int)
            AND t.booked_at < ${window.to}::timestamptz
            ${customerFilter(window, sql`a.customer_id`)}
        ),
        claims AS (
          SELECT i.customer_id, i.id AS inflow_id, i.amount, i.booked_at, o.id AS outflow_id, o.amount AS outflow_amount
          FROM inflows i
          JOIN transactions o
            ON o.account_id = i.account_id
           AND o.direction = 'out'
           AND o.booked_at > i.booked_at
           AND o.booked_at <= i.booked_at + make_interval(hours => ${p.windowHours}::int)
           AND (i.next_inflow_at IS NULL OR o.booked_at < i.next_inflow_at)
        ),
        events AS (
          SELECT customer_id, inflow_id, amount, booked_at, SUM(outflow_amount) AS out_total
          FROM claims
          GROUP BY customer_id, inflow_id, amount, booked_at
          HAVING SUM(outflow_amount) >= amount * ${p.minOutflowRatio}::numeric
        ),
        counted AS (
          SELECT e.*,
                 (SELECT COUNT(*) FROM events f
                  WHERE f.customer_id = e.customer_id
                    AND f.booked_at >= e.booked_at
                    AND f.booked_at < e.booked_at + make_interval(hours => ${eventWindowHours}::int)) AS in_window,
                 CASE WHEN e.booked_at - LAG(e.booked_at) OVER (PARTITION BY e.customer_id ORDER BY e.booked_at, e.inflow_id)
                           <= make_interval(hours => ${eventWindowHours}::int)
                      THEN 0 ELSE 1 END AS starts_episode
          FROM events e
        ),
        episodes AS (
          SELECT customer_id, COUNT(*) AS events, MAX(in_window) AS peak_events,
                 SUM(amount) AS inflow_total, SUM(out_total) AS outflow_total,
                 MIN(booked_at) AS first_at, MAX(booked_at) AS last_at,
                 array_agg(inflow_id ORDER BY booked_at, inflow_id) AS inflow_ids
          FROM (SELECT *, SUM(starts_episode) OVER (PARTITION BY customer_id ORDER BY booked_at, inflow_id) AS episode
                FROM counted) x
          GROUP BY customer_id, episode
          HAVING MAX(in_window) >= ${p.minEvents}::int AND MAX(booked_at) >= ${window.from}::timestamptz
        )
        -- Transaction ids are collected separately so joining claims cannot inflate the counts above.
        SELECT ep.customer_id, ep.events, ep.peak_events,
               ep.inflow_total::text AS inflow_total,
               ep.outflow_total::text AS outflow_total,
               ep.first_at, ep.last_at,
               (SELECT array_agg(x.id ORDER BY x.id)
                FROM (SELECT unnest(ep.inflow_ids) AS id
                      UNION
                      SELECT c.outflow_id FROM claims c WHERE c.inflow_id = ANY(ep.inflow_ids)) x) AS transaction_ids
        FROM episodes ep
        ORDER BY ep.customer_id, ep.first_at
      `,
      row,
    );

    return rows.map((r) => ({
      customerId: r.customer_id,
      score: clampScore(55 + 10 * r.events),
      periodStart: r.first_at,
      periodEnd: r.last_at,
      transactionIds: r.transaction_ids,
      dedupeKey: `${r.customer_id}:${r.transaction_ids[0] ?? 0}`,
      summary: `${r.events} inflows of ${euros(p.minInflowEur.toFixed(2))} or more were mostly paid out again within ${p.windowHours} hours (up to ${r.peak_events} within ${p.eventWindowDays} days; in ${euros(r.inflow_total)}, out ${euros(r.outflow_total)}).`,
      metrics: {
        events: r.events,
        peakEventsWithinWindow: r.peak_events,
        inflowTotal: r.inflow_total,
        outflowTotal: r.outflow_total,
        minOutflowRatio: p.minOutflowRatio,
        windowHours: p.windowHours,
        eventWindowDays: p.eventWindowDays,
      },
    }));
  },
});
