import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addTransactions,
  makeAccount,
  makeCounterparty,
  makeCustomer,
  windowFor,
} from "../../test/factory.js";
import { createTestApp, type TestApp } from "../../test/test-app.js";
import { shellCompanyRule } from "./shell-company.js";

describe("SHELL_COMPANY", () => {
  let t: TestApp;
  let client: number;
  let foreign: number;
  let utility: number;
  const run = (customerId: number) =>
    shellCompanyRule.run(t.ctx.db, windowFor(customerId), shellCompanyRule.defaultParams);

  // €150,000 in and €140,000 straight out abroad during the second quarter.
  async function tradingCompany() {
    const { customerId, accountId } = await makeCustomer(t.ctx.db, { type: "business" });
    await addTransactions(t.ctx.db, [
      {
        accountId,
        direction: "in",
        amount: "150000.00",
        at: "2026-04-10T10:00:00Z",
        counterpartyId: client,
      },
      {
        accountId,
        direction: "out",
        amount: "140000.00",
        at: "2026-04-11T10:00:00Z",
        counterpartyId: foreign,
      },
    ]);
    return { customerId, accountId };
  }

  beforeAll(async () => {
    t = createTestApp();
    client = await makeCounterparty(t.ctx.db, { country: "DE" });
    foreign = await makeCounterparty(t.ctx.db, { country: "AE" });
    utility = await makeCounterparty(t.ctx.db, { type: "utility_provider", country: "DE" });
  });
  afterAll(async () => {
    await t.close();
  });

  it("fires on high turnover with no operating costs and funds sent abroad", async () => {
    const { customerId } = await tradingCompany();
    const hits = await run(customerId);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.dedupeKey).toBe(`${customerId}:2026-Q2`);
    expect(hits[0]?.metrics.operatingPayments).toBe(0);
  });

  it("does not fire once the company pays a utility bill", async () => {
    const { customerId, accountId } = await tradingCompany();
    await addTransactions(t.ctx.db, [
      {
        accountId,
        direction: "out",
        amount: "300.00",
        at: "2026-05-05T10:00:00Z",
        counterpartyId: utility,
      },
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });

  it("ignores individual customers", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db, { type: "individual" });
    await addTransactions(t.ctx.db, [
      {
        accountId,
        direction: "in",
        amount: "150000.00",
        at: "2026-04-10T10:00:00Z",
        counterpartyId: client,
      },
      {
        accountId,
        direction: "out",
        amount: "140000.00",
        at: "2026-04-11T10:00:00Z",
        counterpartyId: foreign,
      },
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });
  it("counts payroll paid from the company's other account", async () => {
    const { customerId } = await tradingCompany();
    const payroll = await makeAccount(t.ctx.db, customerId);
    const employee = await makeCounterparty(t.ctx.db, { type: "individual" });
    await addTransactions(t.ctx.db, [
      {
        accountId: payroll,
        direction: "out",
        amount: "2800.00",
        at: "2026-05-28T06:00:00Z",
        counterpartyId: employee,
      },
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });
});
