import type { AlertDetail, Transaction } from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import { buildEvidence } from "./evidence";

function tx(id: number, amount: string, over: Partial<Transaction> = {}): Transaction {
  return {
    id,
    accountId: 1,
    direction: "in",
    amount,
    currency: "EUR",
    channel: "cash",
    reference: `Ref ${id}`,
    bookedAt: "2026-09-01T10:00:00.000Z",
    counterparty: null,
    ...over,
  };
}

const party = (country: string): NonNullable<Transaction["counterparty"]> => ({
  id: 1,
  name: "Example Ltd",
  country,
  type: "business",
});

function alert(
  code: string,
  metrics: Record<string, string | number>,
  params: unknown,
  transactions: Transaction[],
): AlertDetail {
  return {
    id: 1,
    score: 80,
    status: "open",
    assigneeId: null,
    assigneeName: null,
    summary: "Summary",
    periodStart: "2026-09-01T10:00:00.000Z",
    periodEnd: "2026-09-02T10:00:00.000Z",
    createdAt: "2026-10-01T10:00:00.000Z",
    rule: { code, name: code, typology: "structuring", severity: "high" },
    customer: { id: 1, name: "Customer", country: "LU", type: "business", riskRating: "low" },
    ruleVersion: 1,
    evidence: { summary: "Summary", metrics, params, transactionCount: transactions.length },
    transactions,
    caseId: null,
    caseOriginAlertId: null,
    sarId: null,
    customerCase: null,
    closure: null,
  };
}

describe("buildEvidence", () => {
  it("compares structuring deposits with the stored threshold", () => {
    const model = buildEvidence(
      alert(
        "STRUCTURING",
        {
          maxDepositsWithinWindow: 3,
          thresholdEur: "10000.00",
          lowerBoundEur: "9000.00",
          windowDays: 7,
        },
        { minDeposits: 3 },
        [tx(1, "9400.00"), tx(2, "9999.99"), tx(3, "9100.00")],
      ),
    );
    expect(model.tests[0]).toMatchObject({ observed: "3", required: "at least 3" });
    expect(model.tests[1]?.observed).toBe("€9,100.00 to €9,999.99");
    expect(model.schedules[0]?.totals).toEqual([{ label: "Total deposited", amount: "28499.99" }]);
  });

  it("says when profile deviation evidence is only part of the month", () => {
    const model = buildEvidence(
      alert(
        "PROFILE_DEVIATION",
        {
          month: "2026-09",
          turnover: "50000.00",
          expectedMonthlyVolume: "5000.00",
          ratio: "10.00",
          multiplier: 3,
          transactions: 40,
        },
        { minTurnoverEur: 10_000 },
        [tx(1, "100.00"), tx(2, "900.00")],
      ),
    );
    expect(model.caveat).toContain("2 largest of 40 transactions in Sep 2026");
    expect(model.schedules[0]?.rows.map((row) => row.id)).toEqual([2, 1]);
    expect(model.schedules[0]?.totals).toEqual([]);
  });

  it("keys listed countries by their list", () => {
    const model = buildEvidence(
      alert(
        "HIGH_RISK_JURISDICTION",
        { payments: 2, callForActionPayments: 1, listsAsOf: "2026-10-30" },
        { callForAction: ["IR"], increasedMonitoring: ["LB"], minAmountEur: 0 },
        [
          tx(1, "10.00", { counterparty: party("IR") }),
          tx(2, "20.00", { counterparty: party("LB") }),
        ],
      ),
    );
    const schedule = model.schedules[0];
    expect(schedule?.rows.map((row) => schedule.keysFor(row))).toEqual([["A"], ["B"]]);
    expect(model.note).toContain("30 Oct 2026");
    expect(model.tests.map((test) => test.met)).toEqual([true, true]);
    expect(schedule?.totals).toEqual([{ label: "Total in", amount: "30.00" }]);
  });

  it("never nets money in against money out", () => {
    const model = buildEvidence(
      alert(
        "HIGH_RISK_JURISDICTION",
        { payments: 2, callForActionPayments: 0, listsAsOf: "2026-10-30" },
        { callForAction: [], increasedMonitoring: ["LB"], minAmountEur: 0 },
        [
          tx(1, "10.00", { counterparty: party("LB") }),
          tx(2, "20.00", { direction: "out", counterparty: party("LB") }),
        ],
      ),
    );
    expect(model.tests.map((test) => test.met)).toEqual([false, true]);
    expect(model.schedules[0]?.totals).toEqual([
      { label: "Total in", amount: "10.00" },
      { label: "Total out", amount: "20.00" },
    ]);
  });

  it("keeps funnel senders with the same name apart", () => {
    const sender = (id: number) => ({ ...party("LU"), id });
    const model = buildEvidence(
      alert("FUNNEL", { peakSendersWithinWindow: 2, windowDays: 14 }, { minDistinctSenders: 2 }, [
        tx(1, "10.00", { counterparty: sender(1) }),
        tx(2, "20.00", { counterparty: sender(2) }),
      ]),
    );
    const grouping = model.schedules[0]?.groupings?.[0];
    expect(new Set(model.schedules[0]?.rows.map((row) => grouping?.keyOf?.(row))).size).toBe(2);
  });

  it("keys only foreign outgoing money for shell companies", () => {
    const model = buildEvidence(
      alert(
        "SHELL_COMPANY",
        {
          quarter: "2026-Q3",
          inflow: "200000.00",
          outflow: "150000.00",
          foreignOutflow: "120000.00",
          operatingPayments: 0,
        },
        {
          minQuarterlyInflowEur: 100_000,
          minForeignOutflowShare: 0.5,
          maxOperatingPayments: 0,
          evidenceTransactions: 15,
        },
        [
          tx(1, "50.00", { direction: "out", counterparty: party("CY") }),
          tx(2, "40.00", { direction: "out", counterparty: party("LU") }),
        ],
      ),
    );
    const schedule = model.schedules[0];
    expect(schedule?.rows.map((row) => schedule.keysFor(row))).toEqual([["C"], []]);
    expect(model.tests[2]?.observed).toContain("80.0%");
    // Two rows under a limit of fifteen: nothing was left out.
    expect(model.caveat).toBeUndefined();
  });

  it("falls back to the stored figures when the shape is unknown", () => {
    const model = buildEvidence(alert("NEW_RULE", { someMetric: 4 }, {}, [tx(1, "1.00")]));
    expect(model.recognised).toBe(false);
    expect(model.rawMetrics).toEqual([["Some metric", "4"]]);
    expect(buildEvidence(alert("FUNNEL", {}, {}, [])).recognised).toBe(false);
  });
});
