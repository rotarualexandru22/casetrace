import { sql } from "drizzle-orm";
import { z } from "zod";
import { clampScore, customerFilter, decimal, euros, idList, queryRows } from "../sql-helpers.js";
import { defineRule } from "../types.js";

const countryCode = z.string().regex(/^[A-Z]{2}$/);

const paramsSchema = z.object({
  callForAction: z.array(countryCode).max(60).meta({
    title: "Call for action",
    description: "FATF highest-risk list, as country codes; any exposure is significant.",
  }),
  increasedMonitoring: z.array(countryCode).max(60).meta({
    title: "Increased monitoring",
    description: "FATF grey list, as country codes; exposure is weighted lower.",
  }),
  listsAsOf: z.iso.date().meta({
    title: "Lists as of",
    description: "Date of the FATF publication the lists were copied from.",
  }),
  minAmountEur: z.number().int().min(0).max(1_000_000).meta({
    title: "Smallest payment",
    unit: "EUR",
    description: "Payments below this amount are ignored.",
  }),
});

type Params = z.infer<typeof paramsSchema>;

const row = z.object({
  customer_id: z.coerce.number().int(),
  month: z.coerce.date(),
  payments: z.coerce.number().int(),
  total: decimal,
  countries: z.array(z.string()),
  call_for_action_payments: z.coerce.number().int(),
  first_at: z.coerce.date(),
  last_at: z.coerce.date(),
  transaction_ids: idList,
});

// Payments to or from counterparties in jurisdictions on the configured FATF lists,
// grouped per customer and calendar month.
export const highRiskJurisdictionRule = defineRule<Params>({
  code: "HIGH_RISK_JURISDICTION",
  name: "High-risk jurisdiction exposure",
  typology: "high_risk_jurisdiction",
  severity: "high",
  description:
    "Transactions with counterparties in jurisdictions on the FATF lists (call for action or increased monitoring), from a dated snapshot.",
  paramsSchema,
  defaultParams: {
    // FATF public statements of 30 October 2026.
    callForAction: ["KP", "IR", "MM"],
    increasedMonitoring: [
      "AO",
      "BA",
      "BO",
      "CM",
      "HT",
      "IQ",
      "KE",
      "KW",
      "LA",
      "LB",
      "NP",
      "PG",
      "SS",
      "SY",
      "VE",
      "VG",
      "VN",
      "YE",
    ],
    listsAsOf: "2026-10-30",
    minAmountEur: 0,
  },
  async detect(db, window, p) {
    const listed = [...p.callForAction, ...p.increasedMonitoring];
    if (listed.length === 0) return [];
    const callForAction = p.callForAction.length > 0 ? p.callForAction : [""];
    const rows = await queryRows(
      db,
      sql`
        SELECT a.customer_id,
               date_trunc('month', t.booked_at, 'UTC') AS month,
               COUNT(*) AS payments,
               SUM(t.amount)::text AS total,
               array_agg(DISTINCT cp.country::text) AS countries,
               COUNT(*) FILTER (WHERE cp.country IN ${callForAction}) AS call_for_action_payments,
               MIN(t.booked_at) AS first_at, MAX(t.booked_at) AS last_at,
               array_agg(t.id ORDER BY t.booked_at, t.id) AS transaction_ids
        FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        JOIN counterparties cp ON cp.id = t.counterparty_id
        WHERE cp.country IN ${listed}
          AND t.amount >= ${p.minAmountEur.toFixed(2)}::numeric
          AND t.booked_at >= ${window.from}::timestamptz
          AND t.booked_at < ${window.to}::timestamptz
          ${customerFilter(window, sql`a.customer_id`)}
        GROUP BY a.customer_id, date_trunc('month', t.booked_at, 'UTC')
        ORDER BY a.customer_id, month
      `,
      row,
    );

    return rows.map((r) => {
      const month = r.month.toISOString().slice(0, 7);
      const severe = r.call_for_action_payments > 0;
      return {
        customerId: r.customer_id,
        score: clampScore((severe ? 75 : 50) + 3 * r.payments),
        periodStart: r.first_at,
        periodEnd: r.last_at,
        transactionIds: r.transaction_ids,
        dedupeKey: `${r.customer_id}:${month}`,
        summary: `${r.payments} payment(s) totalling ${euros(r.total)} with counterparties in ${r.countries.join(", ")} in ${month} (FATF lists as of ${p.listsAsOf}).`,
        metrics: {
          month,
          payments: r.payments,
          total: r.total,
          countries: r.countries.join(","),
          callForActionPayments: r.call_for_action_payments,
          listsAsOf: p.listsAsOf,
        },
      };
    });
  },
});
