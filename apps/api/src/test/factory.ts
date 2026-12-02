import { randomInt } from "node:crypto";
import type { DbOrTx } from "../db/client.js";
import { accounts, counterparties, customers, transactions } from "../db/schema.js";

type CustomerType = "individual" | "business";
type CounterpartyType =
  "individual" | "business" | "crypto_exchange" | "utility_provider" | "tax_authority";
type Channel = "transfer" | "card" | "cash" | "crypto" | "p2p";

// A unique, syntactically plausible reference so fixtures never collide across test files.
function uniqueRef(prefix: string): string {
  return `${prefix}${Date.now()}${randomInt(1_000_000)}`;
}

// Creates a customer with one EUR account and returns both ids.
export async function makeCustomer(
  db: DbOrTx,
  options: { type?: CustomerType; country?: string; expectedMonthlyVolume?: string } = {},
): Promise<{ customerId: number; accountId: number }> {
  const [customer] = await db
    .insert(customers)
    .values({
      type: options.type ?? "individual",
      name: `Fixture ${uniqueRef("C")}`,
      country: options.country ?? "DE",
      riskRating: "low",
      declaredActivity: "Test fixture",
      expectedMonthlyVolume: options.expectedMonthlyVolume ?? "5000.00",
      onboardedAt: new Date("2020-01-01T00:00:00Z"),
    })
    .returning({ id: customers.id });
  if (!customer) throw new Error("Fixture customer not created");
  return { customerId: customer.id, accountId: await makeAccount(db, customer.id) };
}

// Opens one more EUR account for an existing customer.
export async function makeAccount(db: DbOrTx, customerId: number): Promise<number> {
  const [account] = await db
    .insert(accounts)
    .values({ customerId, iban: uniqueRef("XX"), openedAt: new Date("2020-01-01T00:00:00Z") })
    .returning({ id: accounts.id });
  if (!account) throw new Error("Fixture account not created");
  return account.id;
}

export async function makeCounterparty(
  db: DbOrTx,
  options: { type?: CounterpartyType; country?: string } = {},
): Promise<number> {
  const [row] = await db
    .insert(counterparties)
    .values({
      name: `Fixture ${uniqueRef("P")}`,
      country: options.country ?? "DE",
      type: options.type ?? "business",
      accountRef: uniqueRef("REF"),
    })
    .returning({ id: counterparties.id });
  if (!row) throw new Error("Fixture counterparty not created");
  return row.id;
}

export interface TxInput {
  accountId: number;
  direction: "in" | "out";
  amount: string;
  at: string;
  channel?: Channel;
  counterpartyId?: number | null;
  reference?: string;
}

// Inserts transactions and returns their ids in the same order. Non-cash rows without a
// counterparty get a generic one, since the schema only allows cash without a counterparty.
export async function addTransactions(db: DbOrTx, rows: TxInput[]): Promise<number[]> {
  const needsDefault = rows.some((r) => (r.channel ?? "transfer") !== "cash" && !r.counterpartyId);
  const fallback = needsDefault ? await makeCounterparty(db) : null;
  const inserted = await db
    .insert(transactions)
    .values(
      rows.map((r) => ({
        accountId: r.accountId,
        direction: r.direction,
        amount: r.amount,
        channel: r.channel ?? "transfer",
        counterpartyId:
          (r.channel ?? "transfer") === "cash"
            ? (r.counterpartyId ?? null)
            : (r.counterpartyId ?? fallback),
        reference: r.reference ?? "",
        bookedAt: new Date(r.at),
      })),
    )
    .returning({ id: transactions.id });
  return inserted.map((r) => r.id);
}

// The whole of 2026 as a detection window, narrowed to the given customers.
export function windowFor(...customerIds: number[]) {
  return {
    from: new Date("2026-01-01T00:00:00Z"),
    to: new Date("2027-01-01T00:00:00Z"),
    customerIds,
  };
}
