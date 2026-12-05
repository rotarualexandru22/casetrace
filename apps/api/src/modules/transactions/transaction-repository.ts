import type { TransactionListQuery } from "@casetrace/shared";
import { and, count, desc, eq, gte, lt, type SQL } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import {
  accounts,
  counterparties,
  counterpartyType,
  transactionChannel,
  transactionDirection,
  transactions,
} from "../../db/schema.js";
import { offsetFor } from "../../utils/pagination.js";

// Columns for the public transaction shape; counterparties are LEFT JOINed (cash has none).
export const transactionColumns = {
  id: transactions.id,
  accountId: transactions.accountId,
  direction: transactions.direction,
  amount: transactions.amount,
  currency: transactions.currency,
  channel: transactions.channel,
  reference: transactions.reference,
  bookedAt: transactions.bookedAt,
  counterpartyId: counterparties.id,
  counterpartyName: counterparties.name,
  counterpartyCountry: counterparties.country,
  counterpartyType: counterparties.type,
};

// The shape selected by transactionColumns; counterparty fields are null for cash.
export interface TransactionRow {
  id: number;
  accountId: number;
  direction: (typeof transactionDirection.enumValues)[number];
  amount: string;
  currency: string;
  channel: (typeof transactionChannel.enumValues)[number];
  reference: string;
  bookedAt: Date;
  counterpartyId: number | null;
  counterpartyName: string | null;
  counterpartyCountry: string | null;
  counterpartyType: (typeof counterpartyType.enumValues)[number] | null;
}

// One customer's transactions plus the optional filters; `from` inclusive, `to` exclusive.
function filters(customerId: number, query: TransactionListQuery): SQL | undefined {
  return and(
    eq(accounts.customerId, customerId),
    query.from ? gte(transactions.bookedAt, new Date(query.from)) : undefined,
    query.to ? lt(transactions.bookedAt, new Date(query.to)) : undefined,
    query.channel ? eq(transactions.channel, query.channel) : undefined,
    query.direction ? eq(transactions.direction, query.direction) : undefined,
  );
}

// Newest first; the id breaks ties so pages never overlap or skip rows.
export async function listCustomerTransactions(
  db: DbOrTx,
  customerId: number,
  query: TransactionListQuery,
) {
  const where = filters(customerId, query);
  const [rows, [totals]] = await Promise.all([
    db
      .select(transactionColumns)
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .leftJoin(counterparties, eq(counterparties.id, transactions.counterpartyId))
      .where(where)
      .orderBy(desc(transactions.bookedAt), desc(transactions.id))
      .limit(query.pageSize)
      .offset(offsetFor(query)),
    db
      .select({ total: count() })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(where),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

// A customer's latest transactions, newest first.
export function listRecentTransactions(db: DbOrTx, customerId: number, limit: number) {
  return db
    .select(transactionColumns)
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(counterparties, eq(counterparties.id, transactions.counterpartyId))
    .where(eq(accounts.customerId, customerId))
    .orderBy(desc(transactions.bookedAt), desc(transactions.id))
    .limit(limit);
}
