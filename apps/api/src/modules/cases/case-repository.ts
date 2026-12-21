import type { CaseListQuery, CaseTransactionQuery } from "@casetrace/shared";
import { and, asc, count, desc, eq, exists, inArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx } from "../../db/client.js";
import {
  accounts,
  alertTransactions,
  caseAlerts,
  caseNotes,
  cases,
  counterparties,
  customers,
  transactions,
  users,
} from "../../db/schema.js";
import { queryRows } from "../../rules-engine/sql-helpers.js";
import { offsetFor } from "../../utils/pagination.js";
import { transactionColumns } from "../transactions/transaction-repository.js";

const timestamp = z.coerce.date();
const optionalTimestamp = timestamp.nullable();

const ageingRow = z.object({
  id: z.coerce.number().int(),
  origin_alert_id: z.coerce.number().int().nullable(),
  status: z.enum(cases.status.enumValues),
  priority: z.enum(cases.priority.enumValues),
  assignee_id: z.coerce.number().int(),
  assignee_name: z.string(),
  customer_id: z.coerce.number().int(),
  customer_name: z.string(),
  customer_country: z.string(),
  customer_type: z.enum(customers.type.enumValues),
  customer_risk_rating: z.enum(customers.riskRating.enumValues),
  alert_count: z.coerce.number().int(),
  highest_score: z.coerce.number().int(),
  opened_at: timestamp,
  sla_due_at: timestamp,
  days_open: z.coerce.number().int(),
  sla_breached: z.boolean(),
  returned: z.boolean(),
  rfi_sent_at: optionalTimestamp,
  rfi_due_at: optionalTimestamp,
  rfi_first_reminder_at: optionalTimestamp,
  rfi_final_reminder_at: optionalTimestamp,
  rfi_responded_at: optionalTimestamp,
});

export type CaseRow = z.infer<typeof ageingRow>;

type CaseFilters = Partial<CaseListQuery> & { id?: number };

const isOpen = sql`c.status NOT IN ('closed_reviewed', 'closed_escalated')`;

// Optional conditions joined with AND; every value is a bind parameter.
function where(filters: CaseFilters, userId: number, now: Date): SQL {
  const conditions = [
    filters.id ? sql`c.id = ${filters.id}` : undefined,
    filters.status ? sql`c.status = ${filters.status}::case_status` : undefined,
    filters.priority ? sql`c.priority = ${filters.priority}::case_priority` : undefined,
    filters.customerId ? sql`c.customer_id = ${filters.customerId}` : undefined,
    filters.assignee === "me" ? sql`c.assignee_id = ${userId}` : undefined,
    filters.active ? sql`${isOpen} AND c.status <> 'pending_qa'` : undefined,
    filters.breached ? sql`${isOpen} AND c.sla_due_at < ${now}::timestamptz` : undefined,
  ].filter((condition) => condition !== undefined);
  return conditions.length ? sql`WHERE ${sql.join(conditions, sql` AND `)}` : sql``;
}

// Case ageing: days open and SLA breach per case, with its alerts and any RFI awaiting a decision.
// Open cases come first, the most urgent due date on top.
export function selectCaseAgeing(
  db: DbOrTx,
  filters: CaseFilters,
  userId: number,
  now: Date,
  page: { limit: number; offset: number },
) {
  return queryRows(
    db,
    sql`
      SELECT c.id, c.origin_alert_id, c.status, c.priority, c.opened_at, c.sla_due_at,
             u.id AS assignee_id, u.name AS assignee_name,
             cu.id AS customer_id, cu.name AS customer_name, cu.country AS customer_country,
             cu.type AS customer_type, cu.risk_rating AS customer_risk_rating,
             totals.alert_count, totals.highest_score,
             GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (${now}::timestamptz - c.opened_at)) / 86400))::int
               AS days_open,
             (${isOpen} AND c.sla_due_at < ${now}::timestamptz) AS sla_breached,
             -- Sent back by QA and not yet submitted again.
             (${isOpen} AND c.status <> 'pending_qa' AND COALESCE((
               SELECT q.result = 'returned'
               FROM case_submissions s
               JOIN qa_reviews q ON q.submission_id = s.id
               WHERE s.case_id = c.id
               ORDER BY s.version DESC
               LIMIT 1
             ), FALSE)) AS returned,
             r.sent_at AS rfi_sent_at, r.due_at AS rfi_due_at,
             r.first_reminder_at AS rfi_first_reminder_at,
             r.final_reminder_at AS rfi_final_reminder_at,
             r.responded_at AS rfi_responded_at
      FROM cases c
      JOIN customers cu ON cu.id = c.customer_id
      JOIN users u ON u.id = c.assignee_id
      JOIN LATERAL (
        SELECT COUNT(*) AS alert_count, COALESCE(MAX(a.score), 0) AS highest_score
        FROM case_alerts ca
        JOIN alerts a ON a.id = ca.alert_id
        WHERE ca.case_id = c.id
      ) totals ON TRUE
      LEFT JOIN rfis r ON r.case_id = c.id AND r.outcome IS NULL
      ${where(filters, userId, now)}
      ORDER BY (${isOpen}) DESC, c.sla_due_at ASC, c.id ASC
      LIMIT ${page.limit} OFFSET ${page.offset}
    `,
    ageingRow,
  );
}

export async function countCases(db: DbOrTx, filters: CaseFilters, userId: number, now: Date) {
  const [row] = await queryRows(
    db,
    sql`SELECT COUNT(*) AS total FROM cases c ${where(filters, userId, now)}`,
    z.object({ total: z.coerce.number().int() }),
  );
  return row?.total ?? 0;
}

export async function findCase(db: DbOrTx, id: number) {
  const [row] = await db.select().from(cases).where(eq(cases.id, id));
  return row;
}

// Locks the case row until the transaction ends, so concurrent changes are applied one at a time.
export async function lockCase(db: DbOrTx, id: number) {
  const [row] = await db.select().from(cases).where(eq(cases.id, id)).for("update");
  return row;
}

export type LockedCase = NonNullable<Awaited<ReturnType<typeof lockCase>>>;

// Locks the customer row so two requests cannot both open a case for the same customer.
export async function lockCustomer(db: DbOrTx, customerId: number): Promise<void> {
  await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.id, customerId))
    .for("no key update");
}

export async function findOpenCase(db: DbOrTx, customerId: number) {
  const [row] = await db
    .select({
      id: cases.id,
      originAlertId: cases.originAlertId,
      assigneeId: cases.assigneeId,
      status: cases.status,
    })
    .from(cases)
    .where(
      and(
        eq(cases.customerId, customerId),
        sql`${cases.status} NOT IN ('closed_reviewed', 'closed_escalated')`,
      ),
    );
  return row;
}

export async function findCaseCustomer(db: DbOrTx, caseId: number): Promise<number | undefined> {
  const [row] = await db
    .select({ customerId: cases.customerId })
    .from(cases)
    .where(eq(cases.id, caseId));
  return row?.customerId;
}

// The case an alert belongs to, with the alert that case was opened from (which names it).
export async function findCaseForAlert(db: DbOrTx, alertId: number) {
  const [row] = await db
    .select({ caseId: caseAlerts.caseId, originAlertId: cases.originAlertId })
    .from(caseAlerts)
    .innerJoin(cases, eq(cases.id, caseAlerts.caseId))
    .where(eq(caseAlerts.alertId, alertId));
  return row ?? null;
}

export async function insertCase(db: DbOrTx, values: typeof cases.$inferInsert): Promise<number> {
  const [row] = await db.insert(cases).values(values).returning({ id: cases.id });
  if (!row) throw new Error("Case was not created");
  return row.id;
}

export async function updateCase(
  db: DbOrTx,
  id: number,
  changes: Partial<typeof cases.$inferInsert>,
): Promise<void> {
  await db
    .update(cases)
    .set({ ...changes, updatedAt: new Date() })
    .where(eq(cases.id, id));
}

export async function linkAlerts(db: DbOrTx, caseId: number, alertIds: number[]): Promise<void> {
  await db.insert(caseAlerts).values(alertIds.map((alertId) => ({ caseId, alertId })));
}

export async function insertNote(db: DbOrTx, values: typeof caseNotes.$inferInsert) {
  const [row] = await db.insert(caseNotes).values(values).returning({ id: caseNotes.id });
  if (!row) throw new Error("Note was not created");
  return row.id;
}

export function listNotes(db: DbOrTx, caseId: number) {
  return db
    .select({
      id: caseNotes.id,
      authorName: users.name,
      body: caseNotes.body,
      createdAt: caseNotes.createdAt,
    })
    .from(caseNotes)
    .innerJoin(users, eq(users.id, caseNotes.authorId))
    .where(eq(caseNotes.caseId, caseId))
    .orderBy(asc(caseNotes.createdAt), asc(caseNotes.id));
}

// The customer's transactions, newest first; `flagged` keeps those named by the case's alerts.
export async function listCaseTransactions(
  db: DbOrTx,
  target: { caseId: number; customerId: number },
  query: CaseTransactionQuery,
) {
  const flaggedByCase = exists(
    db
      .select({ one: sql`1` })
      .from(alertTransactions)
      .innerJoin(caseAlerts, eq(caseAlerts.alertId, alertTransactions.alertId))
      .where(
        and(
          eq(caseAlerts.caseId, target.caseId),
          eq(alertTransactions.transactionId, transactions.id),
        ),
      ),
  );
  const filter = and(
    eq(accounts.customerId, target.customerId),
    query.flagged ? flaggedByCase : undefined,
  );
  const [rows, [totals]] = await Promise.all([
    db
      .select(transactionColumns)
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .leftJoin(counterparties, eq(counterparties.id, transactions.counterpartyId))
      .where(filter)
      .orderBy(desc(transactions.bookedAt), desc(transactions.id))
      .limit(query.pageSize)
      .offset(offsetFor(query)),
    db
      .select({ total: count() })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(filter),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

// Which of the case's alerts flagged each of the given transactions.
export function listFlags(db: DbOrTx, caseId: number, transactionIds: number[]) {
  return db
    .select({
      transactionId: alertTransactions.transactionId,
      alertId: alertTransactions.alertId,
    })
    .from(alertTransactions)
    .innerJoin(caseAlerts, eq(caseAlerts.alertId, alertTransactions.alertId))
    .where(
      and(eq(caseAlerts.caseId, caseId), inArray(alertTransactions.transactionId, transactionIds)),
    )
    .orderBy(asc(alertTransactions.alertId));
}
