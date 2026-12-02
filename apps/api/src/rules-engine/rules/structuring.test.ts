import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addTransactions, makeCustomer, windowFor } from "../../test/factory.js";
import { createTestApp, type TestApp } from "../../test/test-app.js";
import { structuringRule } from "./structuring.js";

describe("STRUCTURING", () => {
  let t: TestApp;
  const run = (customerId: number) =>
    structuringRule.run(t.ctx.db, windowFor(customerId), structuringRule.defaultParams);
  const cash = (accountId: number, amount: string, at: string) => ({
    accountId,
    direction: "in" as const,
    amount,
    at,
    channel: "cash" as const,
  });

  beforeAll(() => {
    t = createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  it("fires on three deposits just below €10,000 within seven days", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    const ids = await addTransactions(t.ctx.db, [
      cash(accountId, "9500.00", "2026-03-01T10:00:00Z"),
      cash(accountId, "9800.00", "2026-03-03T10:00:00Z"),
      cash(accountId, "9000.00", "2026-03-06T10:00:00Z"),
    ]);
    const hits = await run(customerId);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.transactionIds).toEqual(ids);
    expect(hits[0]?.metrics.total).toBe("28300.00");
    expect(hits[0]?.summary).toContain("3 deposits");
  });

  it("does not fire on two deposits", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      cash(accountId, "9500.00", "2026-03-01T10:00:00Z"),
      cash(accountId, "9500.00", "2026-03-02T10:00:00Z"),
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });

  it("ignores deposits at the threshold or below the lower bound", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      cash(accountId, "10000.00", "2026-03-01T10:00:00Z"),
      cash(accountId, "8999.99", "2026-03-02T10:00:00Z"),
      cash(accountId, "9999.99", "2026-03-03T10:00:00Z"),
      cash(accountId, "9000.00", "2026-03-04T10:00:00Z"),
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });

  it("does not fire when the deposits are spread wider than the window", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      cash(accountId, "9500.00", "2026-03-01T10:00:00Z"),
      cash(accountId, "9500.00", "2026-03-05T10:00:00Z"),
      cash(accountId, "9500.00", "2026-03-09T10:00:01Z"),
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });

  it("ignores transfers by default, only cash counts", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(
      t.ctx.db,
      ["01", "02", "03"].map((d) => ({
        accountId,
        direction: "in" as const,
        amount: "9500.00",
        at: `2026-03-${d}T10:00:00Z`,
        channel: "transfer" as const,
      })),
    );
    expect(await run(customerId)).toHaveLength(0);
  });
  it("counts a deposit exactly seven days later as inside the window", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      cash(accountId, "9500.00", "2026-05-01T10:00:00Z"),
      cash(accountId, "9500.00", "2026-05-04T10:00:00Z"),
      cash(accountId, "9500.00", "2026-05-08T10:00:00Z"),
    ]);
    expect(await run(customerId)).toHaveLength(1);
  });

  it("includes deposits from just before the window when the episode ends inside it", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    const ids = await addTransactions(t.ctx.db, [
      cash(accountId, "9500.00", "2025-12-30T10:00:00Z"),
      cash(accountId, "9500.00", "2025-12-31T10:00:00Z"),
      cash(accountId, "9500.00", "2026-01-02T10:00:00Z"),
    ]);
    const hits = await run(customerId);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.transactionIds).toEqual(ids);
  });
});
