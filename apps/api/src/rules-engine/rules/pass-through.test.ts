import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addTransactions, makeCounterparty, makeCustomer, windowFor } from "../../test/factory.js";
import { createTestApp, type TestApp } from "../../test/test-app.js";
import { passThroughRule } from "./pass-through.js";

describe("PASS_THROUGH", () => {
  let t: TestApp;
  let sender: number;
  let receiver: number;
  const run = (customerId: number) =>
    passThroughRule.run(t.ctx.db, windowFor(customerId), passThroughRule.defaultParams);

  // An inflow of `amount` and, `hoursLater`, an outflow of `outAmount`.
  const event = (
    accountId: number,
    day: string,
    amount: string,
    outAmount: string,
    hoursLater = 5,
  ) => {
    const inAt = new Date(`2026-04-${day}T08:00:00Z`);
    return [
      {
        accountId,
        direction: "in" as const,
        amount,
        at: inAt.toISOString(),
        counterpartyId: sender,
      },
      {
        accountId,
        direction: "out" as const,
        amount: outAmount,
        at: new Date(inAt.getTime() + hoursLater * 3_600_000).toISOString(),
        counterpartyId: receiver,
      },
    ];
  };

  beforeAll(async () => {
    t = createTestApp();
    sender = await makeCounterparty(t.ctx.db, { type: "individual" });
    receiver = await makeCounterparty(t.ctx.db, { country: "AE" });
  });
  afterAll(async () => {
    await t.close();
  });

  it("fires on two pass-through events close together", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      ...event(accountId, "02", "5000.00", "4500.00"),
      ...event(accountId, "10", "8000.00", "6400.00"),
    ]);
    const hits = await run(customerId);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.metrics.events).toBe(2);
    expect(hits[0]?.transactionIds).toHaveLength(4);
    expect(hits[0]?.dedupeKey).toMatch(new RegExp(`^${customerId}:[0-9]+$`));
  });

  it("does not fire when less than 80% leaves the account", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      ...event(accountId, "02", "5000.00", "3999.99"),
      ...event(accountId, "10", "5000.00", "3999.99"),
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });

  it("does not fire when the money leaves after the 24-hour window", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      ...event(accountId, "02", "5000.00", "5000.00", 25),
      ...event(accountId, "10", "5000.00", "5000.00", 25),
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });

  it("ignores business customers by default", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db, { type: "business" });
    await addTransactions(t.ctx.db, [
      ...event(accountId, "02", "5000.00", "4500.00"),
      ...event(accountId, "10", "5000.00", "4500.00"),
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });
  it("never lets one outflow justify two inflows", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      {
        accountId,
        direction: "in",
        amount: "5000.00",
        at: "2026-04-03T08:00:00Z",
        counterpartyId: sender,
      },
      {
        accountId,
        direction: "in",
        amount: "5000.00",
        at: "2026-04-03T10:00:00Z",
        counterpartyId: sender,
      },
      {
        accountId,
        direction: "out",
        amount: "4500.00",
        at: "2026-04-03T12:00:00Z",
        counterpartyId: receiver,
      },
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });

  it("reports the real outflow total", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      ...event(accountId, "05", "5000.00", "4500.00"),
      ...event(accountId, "06", "5000.00", "4600.00"),
    ]);
    const [hit] = await run(customerId);
    expect(hit?.metrics).toMatchObject({ inflowTotal: "10000.00", outflowTotal: "9100.00" });
  });
  it("fires on two events in different months within 90 days", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      ...event(accountId, "02", "5000.00", "4500.00"),
      {
        accountId,
        direction: "in",
        amount: "6000.00",
        at: "2026-06-20T08:00:00Z",
        counterpartyId: sender,
      },
      {
        accountId,
        direction: "out",
        amount: "5500.00",
        at: "2026-06-20T12:00:00Z",
        counterpartyId: receiver,
      },
    ]);
    expect(await run(customerId)).toHaveLength(1);
  });

  it("does not fire on two events more than 90 days apart", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      ...event(accountId, "02", "5000.00", "4500.00"),
      {
        accountId,
        direction: "in",
        amount: "6000.00",
        at: "2026-08-10T08:00:00Z",
        counterpartyId: sender,
      },
      {
        accountId,
        direction: "out",
        amount: "5500.00",
        at: "2026-08-10T12:00:00Z",
        counterpartyId: receiver,
      },
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });
});
