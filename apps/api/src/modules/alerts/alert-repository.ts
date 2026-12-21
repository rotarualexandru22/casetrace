import type { AlertListQuery } from "@casetrace/shared";
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { DbOrTx } from "../../db/client.js";
import {
  alerts,
  alertTransactions,
  caseAlerts,
  counterparties,
  customers,
  rules,
  sarAlerts,
  transactions,
  users,
} from "../../db/schema.js";
import { offsetFor } from "../../utils/pagination.js";
import { transactionColumns } from "../transactions/transaction-repository.js";

// The users table is joined twice: once for the owner and once for whoever closed the alert.
const assignee = alias(users, "assignee");
const closer = alias(users, "closer");

const alertColumns = {
  id: alerts.id,
  score: alerts.score,
  status: alerts.status,
  assigneeId: alerts.assigneeId,
  assigneeName: assignee.name,
  closedReason: alerts.closedReason,
  closedNote: alerts.closedNote,
  closedByName: closer.name,
  closedAt: alerts.closedAt,
  periodStart: alerts.periodStart,
  periodEnd: alerts.periodEnd,
  createdAt: alerts.createdAt,
  evidence: alerts.evidence,
  ruleVersion: alerts.ruleVersion,
  ruleCode: rules.code,
  ruleName: rules.name,
  ruleTypology: rules.typology,
  ruleSeverity: rules.severity,
  customerId: customers.id,
  customerName: customers.name,
  customerCountry: customers.country,
  customerType: customers.type,
  customerRiskRating: customers.riskRating,
};

function assigneeFilter(query: AlertListQuery, userId: number): SQL | undefined {
  if (query.assignee === "me") return eq(alerts.assigneeId, userId);
  if (query.assignee === "none") return isNull(alerts.assigneeId);
  return undefined;
}

function filters(query: AlertListQuery, userId: number): SQL | undefined {
  return and(
    query.status ? eq(alerts.status, query.status) : undefined,
    query.ruleCode ? eq(rules.code, query.ruleCode) : undefined,
    query.typology ? eq(rules.typology, query.typology) : undefined,
    query.customerId ? eq(alerts.customerId, query.customerId) : undefined,
    query.minScore !== undefined ? gte(alerts.score, query.minScore) : undefined,
    assigneeFilter(query, userId),
    query.periodFrom ? gte(alerts.periodEnd, new Date(query.periodFrom)) : undefined,
    query.periodTo ? lt(alerts.periodStart, new Date(query.periodTo)) : undefined,
  );
}

// Alerts joined with their rule, customer and the staff named on them.
function selectAlerts(db: DbOrTx) {
  return db
    .select(alertColumns)
    .from(alerts)
    .innerJoin(rules, eq(rules.id, alerts.ruleId))
    .innerJoin(customers, eq(customers.id, alerts.customerId))
    .leftJoin(assignee, eq(assignee.id, alerts.assigneeId))
    .leftJoin(closer, eq(closer.id, alerts.closedById));
}

// Highest score first by default; the id breaks ties so pages are stable in either direction.
export async function listAlerts(db: DbOrTx, query: AlertListQuery, userId: number) {
  const where = filters(query, userId);
  const direction = query.order === "asc" ? asc : desc;
  const order =
    query.sort === "activity"
      ? [direction(alerts.periodEnd), direction(alerts.id)]
      : [direction(alerts.score), asc(alerts.id)];
  const [rows, [totals]] = await Promise.all([
    selectAlerts(db)
      .where(where)
      .orderBy(...order)
      .limit(query.pageSize)
      .offset(offsetFor(query)),
    db
      .select({ total: count() })
      .from(alerts)
      .innerJoin(rules, eq(rules.id, alerts.ruleId))
      .where(where),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

export async function findAlert(db: DbOrTx, id: number) {
  const [row] = await selectAlerts(db).where(eq(alerts.id, id)).limit(1);
  return row;
}

// The alerts under investigation in a case, highest score first.
export function listAlertsInCase(db: DbOrTx, caseId: number) {
  return selectAlerts(db)
    .innerJoin(caseAlerts, eq(caseAlerts.alertId, alerts.id))
    .where(eq(caseAlerts.caseId, caseId))
    .orderBy(desc(alerts.score), asc(alerts.id));
}

// The alerts a SAR was raised from, highest score first.
export function listAlertsInSar(db: DbOrTx, sarId: number) {
  return selectAlerts(db)
    .innerJoin(sarAlerts, eq(sarAlerts.alertId, alerts.id))
    .where(eq(sarAlerts.sarId, sarId))
    .orderBy(desc(alerts.score), asc(alerts.id));
}

// Locks the given alert rows in id order, so overlapping requests cannot deadlock.
export function lockAlerts(db: DbOrTx, ids: number[]) {
  return db
    .select({
      id: alerts.id,
      customerId: alerts.customerId,
      score: alerts.score,
      status: alerts.status,
      assigneeId: alerts.assigneeId,
    })
    .from(alerts)
    .where(inArray(alerts.id, ids))
    .orderBy(asc(alerts.id))
    .for("update");
}

// Locks the alert row until the transaction ends, so two analysts cannot change it at once.
// The alert's customer, read without a lock so the customer can be locked first.
export async function findAlertCustomerId(db: DbOrTx, id: number): Promise<number | undefined> {
  const [row] = await db
    .select({ customerId: alerts.customerId })
    .from(alerts)
    .where(eq(alerts.id, id));
  return row?.customerId;
}

export async function lockAlert(db: DbOrTx, id: number) {
  const [row] = await db
    .select({
      status: alerts.status,
      assigneeId: alerts.assigneeId,
      customerId: alerts.customerId,
      score: alerts.score,
    })
    .from(alerts)
    .where(eq(alerts.id, id))
    .for("update");
  return row;
}

export async function updateAlert(
  db: DbOrTx,
  id: number,
  changes: Partial<typeof alerts.$inferInsert>,
): Promise<void> {
  await db.update(alerts).set(changes).where(eq(alerts.id, id));
}

export async function findUserName(db: DbOrTx, userId: number): Promise<string | undefined> {
  const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId));
  return row?.name;
}

// The transactions that triggered the alert, in booking order.
export function listAlertTransactions(db: DbOrTx, alertId: number) {
  return db
    .select(transactionColumns)
    .from(alertTransactions)
    .innerJoin(transactions, eq(transactions.id, alertTransactions.transactionId))
    .leftJoin(counterparties, eq(counterparties.id, transactions.counterpartyId))
    .where(eq(alertTransactions.alertId, alertId))
    .orderBy(asc(transactions.bookedAt), asc(transactions.id));
}

export type AlertRow = NonNullable<Awaited<ReturnType<typeof findAlert>>>;
