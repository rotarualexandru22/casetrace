import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addTransactions, makeCounterparty, makeCustomer, windowFor } from "../../test/factory.js";
import { createTestApp, type TestApp } from "../../test/test-app.js";
import { p2pCryptoRule } from "./p2p-crypto.js";

describe("P2P_CRYPTO", () => {
  let t: TestApp;
  let exchange: number;
  const run = (customerId: number) =>
    p2pCryptoRule.run(t.ctx.db, windowFor(customerId), p2pCryptoRule.defaultParams);

  // `count` P2P payments with the given reference, one every 12 hours from 1 August.
  async function p2pPayments(accountId: number, count: number, reference: string) {
    const senders = await Promise.all(
      Array.from({ length: count }, () => makeCounterparty(t.ctx.db, { type: "individual" })),
    );
    return addTransactions(
      t.ctx.db,
      senders.map((counterpartyId, i) => ({
        accountId,
        direction: "in" as const,
        amount: "150.00",
        at: new Date(Date.UTC(2026, 7, 1, i * 12)).toISOString(),
        channel: "p2p" as const,
        counterpartyId,
        reference,
      })),
    );
  }

  const exchangeTransfer = (accountId: number) =>
    addTransactions(t.ctx.db, [
      {
        accountId,
        direction: "out",
        amount: "1100.00",
        at: "2026-08-07T10:00:00Z",
        counterpartyId: exchange,
      },
    ]);

  beforeAll(async () => {
    t = createTestApp();
    exchange = await makeCounterparty(t.ctx.db, { type: "crypto_exchange", country: "LT" });
  });
  afterAll(async () => {
    await t.close();
  });

  it("fires on eight crypto-referenced P2P payments followed by an exchange transfer", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    const paymentIds = await p2pPayments(accountId, 8, "USDT trade");
    const [exchangeId] = await exchangeTransfer(accountId);
    const hits = await run(customerId);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.transactionIds).toEqual([...paymentIds, exchangeId]);
  });

  it("does not fire on seven payments", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await p2pPayments(accountId, 7, "BTC");
    await exchangeTransfer(accountId);
    expect(await run(customerId)).toHaveLength(0);
  });

  it("does not fire without a transfer to an exchange", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await p2pPayments(accountId, 10, "BTC sale");
    expect(await run(customerId)).toHaveLength(0);
  });

  it("matches keywords as whole words only", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await p2pPayments(accountId, 8, "Ethics course");
    await exchangeTransfer(accountId);
    expect(await run(customerId)).toHaveLength(0);
  });
  it("does not fire on a slow drip of one payment a week", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    const senders = await Promise.all(
      Array.from({ length: 8 }, () => makeCounterparty(t.ctx.db, { type: "individual" })),
    );
    await addTransactions(
      t.ctx.db,
      senders.map((counterpartyId, i) => ({
        accountId,
        direction: "in" as const,
        amount: "150.00",
        at: new Date(Date.UTC(2026, 8, 1 + i * 7, 12)).toISOString(),
        channel: "p2p" as const,
        counterpartyId,
        reference: "BTC",
      })),
    );
    await addTransactions(t.ctx.db, [
      {
        accountId,
        direction: "out",
        amount: "1100.00",
        at: "2026-10-22T10:00:00Z",
        counterpartyId: exchange,
      },
    ]);
    expect(await run(customerId)).toHaveLength(0);
  });

  it("ignores payments above the size cap", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    const senders = await Promise.all(
      Array.from({ length: 8 }, () => makeCounterparty(t.ctx.db, { type: "individual" })),
    );
    await addTransactions(
      t.ctx.db,
      senders.map((counterpartyId, i) => ({
        accountId,
        direction: "in" as const,
        amount: "1500.00",
        at: new Date(Date.UTC(2026, 7, 1, i * 12)).toISOString(),
        channel: "p2p" as const,
        counterpartyId,
        reference: "USDT",
      })),
    );
    await exchangeTransfer(accountId);
    expect(await run(customerId)).toHaveLength(0);
  });
});
