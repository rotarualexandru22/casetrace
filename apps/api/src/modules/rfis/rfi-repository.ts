import { and, asc, count, desc, eq, gt, gte, max, notInArray } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import {
  accounts,
  alerts,
  caseAlerts,
  counterparties,
  rfis,
  transactions,
  users,
} from "../../db/schema.js";
import {
  transactionColumns,
  listRecentTransactions,
} from "../transactions/transaction-repository.js";

const rfiColumns = {
  id: rfis.id,
  caseId: rfis.caseId,
  questions: rfis.questions,
  // Real creation time; unlike sentAt, the demo fast-forward never moves it.
  createdAt: rfis.createdAt,
  sentByName: users.name,
  sentAt: rfis.sentAt,
  dueAt: rfis.dueAt,
  firstReminderAt: rfis.firstReminderAt,
  finalReminderAt: rfis.finalReminderAt,
  response: rfis.response,
  respondedAt: rfis.respondedAt,
  responseSimulated: rfis.responseSimulated,
  outcome: rfis.outcome,
  decisionComment: rfis.decisionComment,
  decidedAt: rfis.decidedAt,
};

function selectRfis(db: DbOrTx) {
  return db.select(rfiColumns).from(rfis).innerJoin(users, eq(users.id, rfis.sentById));
}

// Newest first.
export function listCaseRfis(db: DbOrTx, caseId: number) {
  return selectRfis(db).where(eq(rfis.caseId, caseId)).orderBy(desc(rfis.id));
}

export type RfiRow = Awaited<ReturnType<typeof listCaseRfis>>[number];

// An RFI is only found through the case it belongs to.
export async function findRfi(db: DbOrTx, caseId: number, rfiId: number) {
  const [row] = await selectRfis(db).where(and(eq(rfis.id, rfiId), eq(rfis.caseId, caseId)));
  return row;
}

export async function insertRfi(db: DbOrTx, values: typeof rfis.$inferInsert): Promise<number> {
  const [row] = await db.insert(rfis).values(values).returning({ id: rfis.id });
  if (!row) throw new Error("RFI was not created");
  return row.id;
}

export async function updateRfi(
  db: DbOrTx,
  id: number,
  changes: Partial<typeof rfis.$inferInsert>,
): Promise<void> {
  await db.update(rfis).set(changes).where(eq(rfis.id, id));
}

const REVIEW_ROWS = 10;

function selectCustomerTransactions(db: DbOrTx) {
  return db
    .select(transactionColumns)
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(counterparties, eq(counterparties.id, transactions.counterpartyId));
}

// Transactions booked since the RFI's send date, and alerts outside the case raised since it was
// really created.
export async function findActivitySince(
  db: DbOrTx,
  target: { caseId: number; customerId: number },
  since: { booked: Date; raised: Date },
) {
  const { caseId, customerId } = target;
  const inCase = db
    .select({ id: caseAlerts.alertId })
    .from(caseAlerts)
    .where(eq(caseAlerts.caseId, caseId));
  const booked = and(eq(accounts.customerId, customerId), gte(transactions.bookedAt, since.booked));
  const [[transactionTotals], [alertTotals], rows] = await Promise.all([
    db
      .select({ total: count() })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(booked),
    db
      .select({ total: count() })
      .from(alerts)
      .where(
        and(
          eq(alerts.customerId, customerId),
          gte(alerts.createdAt, since.raised),
          notInArray(alerts.id, inCase),
        ),
      ),
    selectCustomerTransactions(db)
      .where(booked)
      .orderBy(desc(transactions.bookedAt), desc(transactions.id))
      .limit(REVIEW_ROWS),
  ]);
  return {
    transactionCount: transactionTotals?.total ?? 0,
    alertCount: alertTotals?.total ?? 0,
    rows,
  };
}

// The first transactions booked after the activity that the case's alerts flagged.
export async function findActivityAfterFlags(db: DbOrTx, caseId: number, customerId: number) {
  const [period] = await db
    .select({ end: max(alerts.periodEnd) })
    .from(caseAlerts)
    .innerJoin(alerts, eq(alerts.id, caseAlerts.alertId))
    .where(eq(caseAlerts.caseId, caseId));
  // Without alerts there is no flagged period: the latest transactions, oldest first.
  if (!period?.end) return (await listRecentTransactions(db, customerId, REVIEW_ROWS)).reverse();
  return selectCustomerTransactions(db)
    .where(and(eq(accounts.customerId, customerId), gt(transactions.bookedAt, period.end)))
    .orderBy(asc(transactions.bookedAt), asc(transactions.id))
    .limit(REVIEW_ROWS);
}
