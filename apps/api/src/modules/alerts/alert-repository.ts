import type { AlertListQuery } from "@casetrace/shared";
import { and, asc, count, desc, eq, gte, type SQL } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import {
  alerts,
  alertTransactions,
  counterparties,
  customers,
  rules,
  transactions,
} from "../../db/schema.js";
import { offsetFor } from "../../utils/pagination.js";
import { transactionColumns } from "../transactions/transaction-repository.js";

const alertColumns = {
  id: alerts.id,
  score: alerts.score,
  status: alerts.status,
  assigneeId: alerts.assigneeId,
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

function filters(query: AlertListQuery): SQL | undefined {
  return and(
    query.status ? eq(alerts.status, query.status) : undefined,
    query.ruleCode ? eq(rules.code, query.ruleCode) : undefined,
    query.typology ? eq(rules.typology, query.typology) : undefined,
    query.customerId ? eq(alerts.customerId, query.customerId) : undefined,
    query.minScore !== undefined ? gte(alerts.score, query.minScore) : undefined,
  );
}

// Highest score first by default; the id breaks ties so pages are stable.
export async function listAlerts(db: DbOrTx, query: AlertListQuery) {
  const where = filters(query);
  const order =
    query.sort === "newest"
      ? [desc(alerts.createdAt), desc(alerts.id)]
      : [desc(alerts.score), asc(alerts.id)];
  const [rows, [totals]] = await Promise.all([
    db
      .select(alertColumns)
      .from(alerts)
      .innerJoin(rules, eq(rules.id, alerts.ruleId))
      .innerJoin(customers, eq(customers.id, alerts.customerId))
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
  const [row] = await db
    .select(alertColumns)
    .from(alerts)
    .innerJoin(rules, eq(rules.id, alerts.ruleId))
    .innerJoin(customers, eq(customers.id, alerts.customerId))
    .where(eq(alerts.id, id))
    .limit(1);
  return row;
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
