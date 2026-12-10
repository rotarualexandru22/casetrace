import { sql } from "drizzle-orm";
import type { Db } from "../client.js";
import { accounts, counterparties, customers, syntheticLabels, transactions } from "../schema.js";
import type { Dataset } from "./types.js";

// Postgres accepts at most 65,535 bind parameters per statement.
const MAX_PARAMETERS = 65_535;

// Splits rows into INSERT batches that stay under the parameter limit for their column count.
function chunk<T extends object>(rows: T[]): T[][] {
  const columns = rows[0] ? Object.keys(rows[0]).length : 1;
  const size = Math.max(1, Math.floor(MAX_PARAMETERS / columns));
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
      sql`TRUNCATE customer_related_parties, related_parties, qa_reviews, case_submissions, case_red_flags, case_investigations, sar_alerts, sars, rfis, case_notes, case_alerts, cases, alert_transactions, alerts, rule_runs, synthetic_labels, transactions, counterparties, accounts, customers RESTART IDENTITY`,
    );

    for (const part of chunk(dataset.customers.map((c, i) => ({ id: toId(i), ...c })))) {
      await tx.insert(customers).overridingSystemValue().values(part);
    }

    const accountRows = dataset.accounts.map(({ customerIndex, ...a }, i) => ({
      id: toId(i),
      customerId: toId(customerIndex),
      ...a,
    }));
    for (const part of chunk(accountRows)) {
      await tx.insert(accounts).overridingSystemValue().values(part);
    }

    const counterpartyRows = dataset.counterparties.map((c, i) => ({ id: toId(i), ...c }));
    for (const part of chunk(counterpartyRows)) {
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
    for (const part of chunk(transactionRows)) {
      await tx.insert(transactions).overridingSystemValue().values(part);
    }

    const labelRows = dataset.labels.map(({ customerIndex, typology }, i) => ({
      id: toId(i),
      customerId: toId(customerIndex),
      typology,
    }));
    for (const part of chunk(labelRows)) {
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
