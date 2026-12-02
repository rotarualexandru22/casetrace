import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addTransactions, makeCounterparty, makeCustomer, windowFor } from "../../test/factory.js";
import { createTestApp, type TestApp } from "../../test/test-app.js";
import { funnelRule } from "./funnel.js";

describe("FUNNEL", () => {
  let t: TestApp;
  const run = (customerId: number) =>
    funnelRule.run(t.ctx.db, windowFor(customerId), funnelRule.defaultParams);

  // One payment per sender, a day apart, starting on 1 May.
  async function payments(accountId: number, senders: number, type: "individual" | "business") {
    const ids = await Promise.all(
      Array.from({ length: senders }, () => makeCounterparty(t.ctx.db, { type })),
    );
    return addTransactions(
      t.ctx.db,
      ids.map((counterpartyId, i) => ({
        accountId,
        direction: "in" as const,
        amount: "400.00",
        at: new Date(Date.UTC(2026, 4, 1 + i, 12)).toISOString(),
        channel: "p2p" as const,
        counterpartyId,
      })),
    );
  }

  beforeAll(() => {
    t = createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  it("fires on ten distinct private senders within fourteen days", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    const ids = await payments(accountId, 10, "individual");
    const hits = await run(customerId);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.metrics.distinctSenders).toBe(10);
    expect(hits[0]?.transactionIds).toEqual(ids);
  });

  it("does not fire on nine senders", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await payments(accountId, 9, "individual");
    expect(await run(customerId)).toHaveLength(0);
  });

  it("ignores businesses paying invoices", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await payments(accountId, 12, "business");
    expect(await run(customerId)).toHaveLength(0);
  });
});
