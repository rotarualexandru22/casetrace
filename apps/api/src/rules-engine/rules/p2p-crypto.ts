import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  clampScore,
  customerFilter,
  decimal,
  euros,
  idList,
  queryRows,
  regexLiteral,
} from "../sql-helpers.js";
import { defineRule } from "../types.js";

const paramsSchema = z.object({
  keywords: z.array(z.string().min(2).max(30)).min(1).max(20).meta({
    title: "Reference keywords",
    description: "Words in payment references that point to crypto trading; whole words, any case.",
  }),
  maxPaymentEur: z.number().int().min(10).max(100_000).meta({
    title: "Largest payment counted",
    unit: "EUR",
    description: "Larger payments are not typical of P2P trading.",
  }),
  minPayments: z.number().int().min(2).max(100).meta({
    title: "Payments needed",
    unit: "count",
    description: "P2P payments within the window that raise an alert.",
  }),
  windowDays: z.number().int().min(1).max(31).meta({ title: "Window", unit: "days" }),
  followUpDays: z.number().int().min(0).max(31).meta({
    title: "Exchange follow-up",
    unit: "days",
    description: "How long after the last payment a transfer to an exchange still counts.",
  }),
});

type Params = z.infer<typeof paramsSchema>;

const row = z.object({
  customer_id: z.coerce.number().int(),
  payments: z.coerce.number().int(),
  peak_in_window: z.coerce.number().int(),
  senders: z.coerce.number().int(),
  p2p_total: decimal,
  exchange_total: decimal,
  first_at: z.coerce.date(),
  last_at: z.coerce.date(),
  transaction_ids: idList,
});

// Many small P2P payments with crypto references within a short window, followed by a transfer to
// a crypto exchange: a pattern of unregistered peer-to-peer crypto trading. The count uses a sliding
// window; payments closer together than the window are then grouped into one episode.
export const p2pCryptoRule = defineRule<Params>({
  code: "P2P_CRYPTO",
  name: "P2P crypto trading pattern",
  typology: "p2p_crypto",
  severity: "medium",
  description:
    "Many small peer-to-peer payments referencing crypto assets within a short period, followed by transfers to a crypto exchange.",
  paramsSchema,
  defaultParams: {
    keywords: ["btc", "bitcoin", "usdt", "tether", "eth", "crypto"],
    maxPaymentEur: 1_000,
    minPayments: 8,
    windowDays: 7,
    followUpDays: 5,
  },
  async detect(db, window, p) {
    const pattern = `\\m(${p.keywords.map(regexLiteral).join("|")})\\M`;
    const windowHours = p.windowDays * 24;
    const rows = await queryRows(
      db,
      sql`
        WITH payments AS (
          SELECT t.id, a.customer_id, t.account_id, t.counterparty_id, t.amount, t.booked_at
          FROM transactions t
          JOIN accounts a ON a.id = t.account_id
          WHERE t.direction = 'in'
            AND t.channel = 'p2p'
            AND t.amount <= ${p.maxPaymentEur.toFixed(2)}::numeric
            AND t.reference ~* ${pattern}
            AND t.booked_at >= ${window.from}::timestamptz - make_interval(hours => ${windowHours}::int)
            AND t.booked_at < ${window.to}::timestamptz
            ${customerFilter(window, sql`a.customer_id`)}
        ),
        marked AS (
          SELECT *,
                 COUNT(*) OVER (
                   PARTITION BY account_id ORDER BY booked_at
                   RANGE BETWEEN CURRENT ROW AND make_interval(hours => ${windowHours}::int) FOLLOWING
                 ) AS in_window,
                 CASE WHEN booked_at - LAG(booked_at) OVER (PARTITION BY account_id ORDER BY booked_at, id)
                           <= make_interval(hours => ${windowHours}::int)
                      THEN 0 ELSE 1 END AS starts_episode
          FROM payments
        ),
        episodes AS (
          SELECT customer_id, account_id,
                 COUNT(*) AS payments, MAX(in_window) AS peak_in_window,
                 COUNT(DISTINCT counterparty_id) AS senders,
                 SUM(amount) AS p2p_total, MIN(booked_at) AS first_at, MAX(booked_at) AS last_at,
                 array_agg(id ORDER BY booked_at, id) AS payment_ids
          FROM (SELECT *, SUM(starts_episode) OVER (PARTITION BY account_id ORDER BY booked_at, id) AS episode
                FROM marked) m
          GROUP BY customer_id, account_id, episode
          HAVING MAX(in_window) >= ${p.minPayments}::int AND MAX(booked_at) >= ${window.from}::timestamptz
        )
        SELECT e.customer_id, e.payments, e.peak_in_window, e.senders, e.p2p_total::text AS p2p_total,
               x.exchange_total::text AS exchange_total, e.first_at, e.last_at,
               e.payment_ids || x.exchange_ids AS transaction_ids
        FROM episodes e
        CROSS JOIN LATERAL (
          SELECT SUM(o.amount) AS exchange_total, array_agg(o.id ORDER BY o.booked_at, o.id) AS exchange_ids
          FROM transactions o
          JOIN counterparties cp ON cp.id = o.counterparty_id
          WHERE o.account_id = e.account_id
            AND o.direction = 'out'
            AND cp.type = 'crypto_exchange'
            AND o.booked_at >= e.first_at
            AND o.booked_at <= e.last_at + make_interval(hours => ${p.followUpDays * 24}::int)
        ) x
        WHERE x.exchange_total IS NOT NULL
        ORDER BY e.customer_id, e.first_at
      `,
      row,
    );

    return rows.map((r) => ({
      customerId: r.customer_id,
      score: clampScore(50 + 2 * r.peak_in_window + (r.senders >= 10 ? 10 : 0)),
      periodStart: r.first_at,
      periodEnd: r.last_at,
      transactionIds: r.transaction_ids,
      dedupeKey: `${r.customer_id}:${r.transaction_ids[0] ?? 0}`,
      summary: `${r.payments} P2P payments from ${r.senders} senders with crypto references (up to ${r.peak_in_window} within ${p.windowDays} days, total ${euros(r.p2p_total)}), followed by ${euros(r.exchange_total)} sent to a crypto exchange.`,
      metrics: {
        payments: r.payments,
        peakPaymentsWithinWindow: r.peak_in_window,
        senders: r.senders,
        p2pTotal: r.p2p_total,
        exchangeTotal: r.exchange_total,
        windowDays: p.windowDays,
      },
    }));
  },
});
