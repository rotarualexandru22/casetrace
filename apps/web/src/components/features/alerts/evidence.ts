import type { AlertDetail, Transaction } from "@casetrace/shared";
import { z } from "zod";
import { formatDate, formatMoney, formatShare, percentOf, sumAmounts, toCents } from "@/lib/format";
import { countryName } from "./labels";

// One condition of the rule: what was observed against what was required.
export interface EvidenceTest {
  key: string;
  label: string;
  observed: string;
  required: string;
  // False when this branch of the rule did not hold; a fired rule meets every other test.
  met?: boolean;
}

export interface Grouping {
  id: string;
  label: string;
  // The heading of a row's group; an empty heading leaves rows ungrouped.
  groupOf: (tx: Transaction) => string;
  // Tells apart groups that share a heading.
  keyOf?: (tx: Transaction) => string;
}

export interface Schedule {
  id: string;
  title: string;
  rows: Transaction[];
  // Which tests a row counts toward.
  keysFor: (tx: Transaction) => string[];
  totals: { label: string; amount: string }[];
  extra?: { header: string; valueFor: (tx: Transaction) => string };
  groupings?: Grouping[];
  keywords?: string[];
}

export interface EvidenceModel {
  recognised: boolean;
  tests: EvidenceTest[];
  schedules: Schedule[];
  // Shown when the attached transactions are only part of the activity.
  caveat?: string;
  note?: string;
  rawMetrics?: [string, string][];
}

const money = z.string().regex(/^-?\d+(\.\d+)?$/);
const count = z.number();
const countryList = z.array(z.string());

const euros = (value: string | number) =>
  formatMoney(typeof value === "number" ? value.toFixed(2) : value);

const amounts = (rows: Transaction[]) => rows.map((tx) => tx.amount);
const incoming = (rows: Transaction[]) => rows.filter((tx) => tx.direction === "in");
const outgoing = (rows: Transaction[]) => rows.filter((tx) => tx.direction === "out");
const total = (label: string, rows: Transaction[]) => ({
  label,
  amount: sumAmounts(amounts(rows)),
});
// Money in and money out are never added into one figure.
const directionTotals = (rows: Transaction[]) =>
  [
    { label: "Total in", rows: incoming(rows) },
    { label: "Total out", rows: outgoing(rows) },
  ]
    .filter((side) => side.rows.length > 0)
    .map((side) => total(side.label, side.rows));
const byAmount = (rows: Transaction[]) =>
  [...rows].sort((a, b) => Number(toCents(b.amount) - toCents(a.amount)) || a.id - b.id);

function extremes(rows: Transaction[]): { smallest: string; largest: string } {
  const sorted = byAmount(rows);
  return { smallest: sorted.at(-1)?.amount ?? "0", largest: sorted[0]?.amount ?? "0" };
}

const monthLabel = (month: string) => formatDate(`${month}-01T00:00:00Z`).slice(3);

// Builds a rule's model only when the stored metrics and parameters have the expected shape.
function rule<M extends z.ZodType, P extends z.ZodType>(
  metricsSchema: M,
  paramsSchema: P,
  build: (m: z.infer<M>, p: z.infer<P>, alert: AlertDetail) => Omit<EvidenceModel, "recognised">,
) {
  return (alert: AlertDetail): EvidenceModel | undefined => {
    const metrics = metricsSchema.safeParse(alert.evidence.metrics);
    const params = paramsSchema.safeParse(alert.evidence.params);
    if (!metrics.success || !params.success) return undefined;
    return { recognised: true, ...build(metrics.data, params.data, alert) };
  };
}

const RULES: Record<string, (alert: AlertDetail) => EvidenceModel | undefined> = {
  STRUCTURING: rule(
    z.object({
      maxDepositsWithinWindow: count,
      thresholdEur: money,
      lowerBoundEur: money,
      windowDays: count,
    }),
    z.object({ minDeposits: count }),
    (m, p, alert) => {
      const range = extremes(alert.transactions);
      return {
        tests: [
          {
            key: "A",
            label: `Deposits within ${m.windowDays} days`,
            observed: String(m.maxDepositsWithinWindow),
            required: `at least ${p.minDeposits}`,
          },
          {
            key: "B",
            label: "Each deposit just below the threshold",
            observed: `${euros(range.smallest)} to ${euros(range.largest)}`,
            required: `from ${euros(m.lowerBoundEur)} to below ${euros(m.thresholdEur)}`,
          },
        ],
        schedules: [
          {
            id: "deposits",
            title: "Deposits",
            rows: alert.transactions,
            keysFor: () => ["A", "B"],
            totals: [total("Total deposited", alert.transactions)],
            extra: {
              header: "Of threshold",
              valueFor: (tx) => percentOf(tx.amount, m.thresholdEur),
            },
          },
        ],
      };
    },
  ),

  PASS_THROUGH: rule(
    z.object({
      peakEventsWithinWindow: count,
      inflowTotal: money,
      outflowTotal: money,
      minOutflowRatio: count,
      windowHours: count,
      eventWindowDays: count,
    }),
    z.object({ minInflowEur: count, minEvents: count }),
    (m, p, alert) => ({
      tests: [
        {
          key: "A",
          label: `Pass-through events within ${m.eventWindowDays} days`,
          observed: String(m.peakEventsWithinWindow),
          required: `at least ${p.minEvents}`,
        },
        {
          key: "B",
          label: `Paid out again within ${m.windowHours} hours`,
          observed: `${percentOf(m.outflowTotal, m.inflowTotal)} across all events`,
          required: `at least ${formatShare(m.minOutflowRatio)} of each inflow`,
        },
        {
          key: "C",
          label: "Size of each inflow",
          observed: `smallest ${euros(extremes(incoming(alert.transactions)).smallest)}`,
          required: `at least ${euros(p.minInflowEur)}`,
        },
      ],
      schedules: [
        {
          id: "flows",
          title: "Money in and out",
          rows: alert.transactions,
          keysFor: (tx) => (tx.direction === "in" ? ["A", "C"] : ["B"]),
          totals: [
            total("Total in", incoming(alert.transactions)),
            total("Total out", outgoing(alert.transactions)),
          ],
        },
      ],
      note: "The rule stores totals only. It does not record which outgoing payment answered which inflow.",
    }),
  ),

  FUNNEL: rule(
    z.object({ peakSendersWithinWindow: count, windowDays: count }),
    z.object({ minDistinctSenders: count }),
    (m, p, alert) => ({
      tests: [
        {
          key: "A",
          label: `Different senders within ${m.windowDays} days`,
          observed: String(m.peakSendersWithinWindow),
          required: `at least ${p.minDistinctSenders}`,
        },
      ],
      schedules: [
        {
          id: "payments",
          title: "Incoming payments",
          rows: alert.transactions,
          keysFor: () => ["A"],
          totals: [total("Total received", alert.transactions)],
          groupings: [
            {
              id: "sender",
              label: "By sender",
              groupOf: (tx) => tx.counterparty?.name ?? "Unknown",
              keyOf: (tx) => String(tx.counterparty?.id ?? "unknown"),
            },
            { id: "date", label: "By date", groupOf: () => "" },
          ],
        },
      ],
    }),
  ),

  HIGH_RISK_JURISDICTION: rule(
    z.object({ payments: count, callForActionPayments: count, listsAsOf: z.string() }),
    z.object({ callForAction: countryList, increasedMonitoring: countryList, minAmountEur: count }),
    (m, p, alert) => {
      const keyFor = (tx: Transaction) => {
        const country = tx.counterparty?.country ?? "";
        if (p.callForAction.includes(country)) return ["A"];
        return p.increasedMonitoring.includes(country) ? ["B"] : [];
      };
      const required = `any payment of at least ${euros(p.minAmountEur)}`;
      return {
        tests: [
          {
            key: "A",
            label: "Counterparty on the FATF call-for-action list",
            observed: `${m.callForActionPayments} payment(s)`,
            required,
            met: m.callForActionPayments > 0,
          },
          {
            key: "B",
            label: "Counterparty on the FATF increased-monitoring list",
            observed: `${m.payments - m.callForActionPayments} payment(s)`,
            required,
            met: m.payments - m.callForActionPayments > 0,
          },
        ],
        schedules: [
          {
            id: "exposure",
            title: "Payments by country",
            rows: alert.transactions,
            keysFor: keyFor,
            totals: directionTotals(alert.transactions),
            groupings: [
              {
                id: "country",
                label: "By country",
                groupOf: (tx) => {
                  const country = tx.counterparty?.country;
                  return country ? `${countryName(country)} (${country})` : "Unknown country";
                },
              },
            ],
          },
        ],
        note: `FATF lists as of ${formatDate(`${m.listsAsOf}T00:00:00Z`)}, a dated snapshot rather than live screening.`,
      };
    },
  ),

  PROFILE_DEVIATION: rule(
    z.object({
      month: z.string(),
      turnover: money,
      expectedMonthlyVolume: money,
      ratio: money,
      multiplier: count,
      transactions: count,
    }),
    z.object({ minTurnoverEur: count }),
    (m, p, alert) => {
      const attached = alert.transactions.length;
      return {
        tests: [
          {
            key: "A",
            label: `Turnover in ${monthLabel(m.month)} against the declared volume`,
            observed: `${euros(m.turnover)}, ${m.ratio} times declared`,
            required: `above ${m.multiplier} times ${euros(m.expectedMonthlyVolume)}`,
          },
          {
            key: "B",
            label: "Size of the monthly turnover",
            observed: euros(m.turnover),
            required: `at least ${euros(p.minTurnoverEur)}`,
          },
        ],
        schedules: [
          {
            id: "largest",
            title: "Largest transactions of the month",
            rows: byAmount(alert.transactions),
            keysFor: () => [],
            totals: [],
          },
        ],
        ...(attached < m.transactions && {
          caveat: `Partial evidence: the ${attached} largest of ${m.transactions} transactions in ${monthLabel(m.month)} are attached.`,
        }),
      };
    },
  ),

  SHELL_COMPANY: rule(
    z.object({
      quarter: z.string(),
      inflow: money,
      outflow: money,
      foreignOutflow: money,
      operatingPayments: count,
    }),
    z.object({
      minQuarterlyInflowEur: count,
      minForeignOutflowShare: count,
      maxOperatingPayments: count,
      evidenceTransactions: count,
    }),
    (m, p, alert) => ({
      tests: [
        {
          key: "A",
          label: `Money received in ${m.quarter}`,
          observed: euros(m.inflow),
          required: `at least ${euros(p.minQuarterlyInflowEur)}`,
        },
        {
          key: "B",
          label: "Payroll, utility and tax payments",
          observed: String(m.operatingPayments),
          required: `at most ${p.maxOperatingPayments}`,
        },
        {
          key: "C",
          label: "Share of outgoing money sent abroad",
          observed: `${percentOf(m.foreignOutflow, m.outflow)} (${euros(m.foreignOutflow)} of ${euros(m.outflow)})`,
          required: `at least ${formatShare(p.minForeignOutflowShare)}`,
        },
      ],
      schedules: [
        {
          id: "largest",
          title: "Largest transactions of the quarter",
          rows: byAmount(alert.transactions),
          keysFor: (tx) =>
            tx.direction === "out" &&
            tx.counterparty &&
            tx.counterparty.country !== alert.customer.country
              ? ["C"]
              : [],
          totals: [],
        },
      ],
      // Fewer rows than the rule's limit means the whole quarter is attached.
      ...(alert.transactions.length >= p.evidenceTransactions && {
        caveat: `Evidence may be partial: the rule attaches at most the ${p.evidenceTransactions} largest transactions of ${m.quarter}, and the quarter's transaction count is not stored.`,
      }),
    }),
  ),

  P2P_CRYPTO: rule(
    z.object({
      peakPaymentsWithinWindow: count,
      p2pTotal: money,
      exchangeTotal: money,
      windowDays: count,
    }),
    z.object({
      keywords: z.array(z.string()),
      maxPaymentEur: count,
      minPayments: count,
      followUpDays: count,
    }),
    (m, p, alert) => ({
      tests: [
        {
          key: "A",
          label: `P2P payments within ${m.windowDays} days`,
          observed: String(m.peakPaymentsWithinWindow),
          required: `at least ${p.minPayments}`,
        },
        {
          key: "B",
          label: "Small payments with a crypto reference",
          observed: `largest ${euros(extremes(incoming(alert.transactions)).largest)}`,
          required: `each at most ${euros(p.maxPaymentEur)}, reference mentioning ${p.keywords.join(", ")}`,
        },
        {
          key: "C",
          label: "Transfers to a crypto exchange",
          observed: euros(m.exchangeTotal),
          required: `sent within ${p.followUpDays} days of the payments`,
        },
      ],
      schedules: [
        {
          id: "inflows",
          title: "P2P payments received",
          rows: incoming(alert.transactions),
          keysFor: () => ["A", "B"],
          totals: [total("Total received", incoming(alert.transactions))],
          keywords: p.keywords,
        },
        {
          id: "exchange",
          title: "Sent to crypto exchanges",
          rows: outgoing(alert.transactions),
          keysFor: () => ["C"],
          totals: [total("Total sent", outgoing(alert.transactions))],
        },
      ],
    }),
  ),
};

const humanize = (name: string) => {
  const words = name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

// Falls back to the stored figures when a rule is unknown or its evidence has another shape.
export function buildEvidence(alert: AlertDetail): EvidenceModel {
  return (
    RULES[alert.rule.code]?.(alert) ?? {
      recognised: false,
      tests: [],
      schedules: [
        {
          id: "all",
          title: "Attached transactions",
          rows: alert.transactions,
          keysFor: () => [],
          totals: [],
        },
      ],
      rawMetrics: Object.entries(alert.evidence.metrics).map(([name, value]) => [
        humanize(name),
        String(value),
      ]),
    }
  );
}
