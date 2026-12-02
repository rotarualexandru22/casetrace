import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addTransactions, makeAccount, makeCustomer, windowFor } from "../../test/factory.js";
import { createTestApp, type TestApp } from "../../test/test-app.js";
import { profileDeviationRule } from "./profile-deviation.js";

describe("PROFILE_DEVIATION", () => {
  let t: TestApp;
  const run = (customerId: number) =>
    profileDeviationRule.run(t.ctx.db, windowFor(customerId), profileDeviationRule.defaultParams);

  // A customer declaring €5,000 a month whose July turnover is split into an inflow and an outflow.
  async function customerWithJulyTurnover(inflow: string, outflow: string) {
    const { customerId, accountId } = await makeCustomer(t.ctx.db, {
      expectedMonthlyVolume: "5000.00",
    });
    await addTransactions(t.ctx.db, [
      { accountId, direction: "in", amount: inflow, at: "2026-07-05T10:00:00Z" },
      { accountId, direction: "out", amount: outflow, at: "2026-07-20T10:00:00Z" },
    ]);
    return customerId;
  }

  beforeAll(() => {
    t = createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  it("fires when turnover is above three times the declared volume", async () => {
    const hits = await run(await customerWithJulyTurnover("10000.00", "5000.01"));
    expect(hits).toHaveLength(1);
    expect(hits[0]?.metrics).toMatchObject({
      month: "2026-07",
      ratio: "3.00",
      turnover: "15000.01",
    });
  });

  it("does not fire at exactly three times the declared volume", async () => {
    expect(await run(await customerWithJulyTurnover("10000.00", "5000.00"))).toHaveLength(0);
  });
  it("adds up turnover across all of the customer's accounts", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db, {
      expectedMonthlyVolume: "5000.00",
    });
    const second = await makeAccount(t.ctx.db, customerId);
    await addTransactions(t.ctx.db, [
      { accountId, direction: "in", amount: "8000.00", at: "2026-07-05T10:00:00Z" },
      { accountId: second, direction: "out", amount: "8000.00", at: "2026-07-06T10:00:00Z" },
    ]);
    const hits = await run(customerId);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.transactionIds).toHaveLength(2);
  });
});
