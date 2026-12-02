import type { Db } from "../db/client.js";
import { accounts, counterparties, customers, transactions } from "../db/schema.js";

const channels = ["transfer", "card", "cash"] as const;

// First fixture day; customer 1 has one transaction per day from here.
export const FIXTURE_START = new Date("2026-01-01T10:00:00Z");
export const FIXTURE_DAY_MS = 24 * 60 * 60 * 1000;

// Small, hand-made data so test expectations can be read straight from this file.
export const FIXTURE = {
  customerWithHistory: { name: "Nora 100% Fixture_Test", transactionCount: 30 },
  quietCustomer: { name: "Quiet Holdings BV", transactionCount: 2 },
};

export async function insertFixtures(db: Db): Promise<{ historyId: number; quietId: number }> {
  const [history, quiet] = await db
    .insert(customers)
    .values([
      {
        type: "individual",
        name: FIXTURE.customerWithHistory.name,
        country: "LU",
        riskRating: "medium",
        declaredActivity: "Teacher",
        expectedMonthlyVolume: "5000.00",
        onboardedAt: new Date("2020-01-01T00:00:00Z"),
      },
      {
        type: "business",
        name: FIXTURE.quietCustomer.name,
        country: "LU",
        riskRating: "low",
        declaredActivity: "Logistics",
        expectedMonthlyVolume: "90000.00",
        onboardedAt: new Date("2021-06-01T00:00:00Z"),
      },
    ])
    .returning({ id: customers.id });
  if (!history || !quiet) throw new Error("Fixture customers were not created");

  const [historyAccount, quietAccount] = await db
    .insert(accounts)
    .values([
      {
        customerId: history.id,
        iban: "DE89370400440532013000",
        openedAt: new Date("2020-01-01T00:00:00Z"),
      },
      {
        customerId: quiet.id,
        iban: "NL91ABNA0417164300",
        openedAt: new Date("2021-06-01T00:00:00Z"),
      },
    ])
    .returning({ id: accounts.id });
  if (!historyAccount || !quietAccount) throw new Error("Fixture accounts were not created");

  const [shop] = await db
    .insert(counterparties)
    .values({
      name: "Fixture Shop GmbH",
      country: "DE",
      type: "business",
      iban: "DE02120300000000202051",
    })
    .returning({ id: counterparties.id });
  if (!shop) throw new Error("Fixture counterparty was not created");

  // Customer 1: one transaction per day, channels rotating transfer, card, cash; even days are inflows.
  const history30 = Array.from({ length: FIXTURE.customerWithHistory.transactionCount }, (_, i) => {
    const channel = channels[i % channels.length] ?? "transfer";
    return {
      accountId: historyAccount.id,
      counterpartyId: channel === "cash" ? null : shop.id,
      direction: i % 2 === 0 ? ("in" as const) : ("out" as const),
      amount: `${100 + i}.50`,
      channel,
      reference: `Fixture ${i + 1}`,
      bookedAt: new Date(FIXTURE_START.getTime() + i * FIXTURE_DAY_MS),
    };
  });
  await db.insert(transactions).values([
    ...history30,
    {
      accountId: quietAccount.id,
      counterpartyId: shop.id,
      direction: "in",
      amount: "25000.00",
      channel: "transfer",
      reference: "Invoice 1",
      bookedAt: new Date("2026-03-01T09:00:00Z"),
    },
    {
      accountId: quietAccount.id,
      counterpartyId: shop.id,
      direction: "out",
      amount: "12000.00",
      channel: "transfer",
      reference: "Supplier",
      bookedAt: new Date("2026-03-02T09:00:00Z"),
    },
  ]);

  return { historyId: history.id, quietId: quiet.id };
}
