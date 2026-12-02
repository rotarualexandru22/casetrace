import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addTransactions, makeCounterparty, makeCustomer, windowFor } from "../../test/factory.js";
import { createTestApp, type TestApp } from "../../test/test-app.js";
import { highRiskJurisdictionRule } from "./high-risk-jurisdiction.js";

describe("HIGH_RISK_JURISDICTION", () => {
  let t: TestApp;
  const run = (customerId: number) =>
    highRiskJurisdictionRule.run(
      t.ctx.db,
      windowFor(customerId),
      highRiskJurisdictionRule.defaultParams,
    );

  async function customerPaying(country: string) {
    const { customerId, accountId } = await makeCustomer(t.ctx.db, { type: "business" });
    const counterpartyId = await makeCounterparty(t.ctx.db, { country });
    await addTransactions(t.ctx.db, [
      {
        accountId,
        direction: "out",
        amount: "12000.00",
        at: "2026-06-10T10:00:00Z",
        counterpartyId,
      },
    ]);
    return customerId;
  }

  beforeAll(() => {
    t = createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  it("fires with a high score for a call-for-action country", async () => {
    const hits = await run(await customerPaying("IR"));
    expect(hits).toHaveLength(1);
    expect(hits[0]?.score).toBeGreaterThanOrEqual(75);
    expect(hits[0]?.metrics.listsAsOf).toBe("2026-10-30");
  });

  it("fires with a lower score for an increased-monitoring country", async () => {
    const hits = await run(await customerPaying("LB"));
    expect(hits).toHaveLength(1);
    expect(hits[0]?.score).toBeLessThan(75);
  });

  it("does not fire for an unlisted country", async () => {
    expect(await run(await customerPaying("FR"))).toHaveLength(0);
  });
});
