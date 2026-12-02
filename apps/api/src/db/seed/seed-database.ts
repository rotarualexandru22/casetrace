import { sql } from "drizzle-orm";
import type { Db } from "../client.js";
import { accounts, counterparties, customers, syntheticLabels, transactions } from "../schema.js";
import type { Dataset } from "./types.js";

// Rows per INSERT; keeps each statement well under the 65,535 parameter limit.
const BATCH_SIZE = 5000;

function chunk<T>(rows: T[], size: number): T[][] {
  const parts: T[][] = [];
  for (let i = 0; i < rows.length; i += size) parts.push(rows.slice(i, i + size));
  return parts;
}

// Array index n becomes database id n + 1.
const toId = (index: number) => index + 1;

export interface SeedSummary {
  customers: number;
  accounts: number;
  counterparties: number;
  transactions: number;
  labels: number;
}

// Replaces all synthetic data in one database transaction: either everything is written or nothing.
export async function seedDatabase(db: Db, dataset: Dataset): Promise<SeedSummary> {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`TRUNCATE synthetic_labels, transactions, counterparties, accounts, customers RESTART IDENTITY`,
    );

    for (const part of chunk(
      dataset.customers.map((c, i) => ({ id: toId(i), ...c })),
      BATCH_SIZE,
    )) {
      await tx.insert(customers).overridingSystemValue().values(part);
    }

    const accountRows = dataset.accounts.map(({ customerIndex, ...a }, i) => ({
      id: toId(i),
      customerId: toId(customerIndex),
      ...a,
    }));
    for (const part of chunk(accountRows, BATCH_SIZE)) {
      await tx.insert(accounts).overridingSystemValue().values(part);
    }

    const counterpartyRows = dataset.counterparties.map((c, i) => ({ id: toId(i), ...c }));
    for (const part of chunk(counterpartyRows, BATCH_SIZE)) {
      await tx.insert(counterparties).overridingSystemValue().values(part);
    }

    const transactionRows = dataset.transactions.map(
      ({ accountIndex, counterpartyIndex, ...t }, i) => ({
        id: toId(i),
        accountId: toId(accountIndex),
        counterpartyId: counterpartyIndex === null ? null : toId(counterpartyIndex),
        ...t,
      }),
    );
    for (const part of chunk(transactionRows, BATCH_SIZE)) {
      await tx.insert(transactions).overridingSystemValue().values(part);
    }

    const labelRows = dataset.labels.map(({ customerIndex, typology }, i) => ({
      id: toId(i),
      customerId: toId(customerIndex),
      typology,
    }));
    for (const part of chunk(labelRows, BATCH_SIZE)) {
      await tx.insert(syntheticLabels).overridingSystemValue().values(part);
    }

    // Explicit ids do not advance identity sequences, so move each one past the highest id.
    for (const table of [
      "customers",
      "accounts",
      "counterparties",
      "transactions",
      "synthetic_labels",
    ]) {
      await tx.execute(
        sql`SELECT setval(pg_get_serial_sequence(${table}, 'id'), (SELECT COALESCE(MAX(id), 0) + 1 FROM ${sql.identifier(table)}), false)`,
      );
    }
  });

  return {
    customers: dataset.customers.length,
    accounts: dataset.accounts.length,
    counterparties: dataset.counterparties.length,
    transactions: dataset.transactions.length,
    labels: dataset.labels.length,
  };
}
