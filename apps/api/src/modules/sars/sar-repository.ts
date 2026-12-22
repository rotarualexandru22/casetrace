import type { SarListQuery } from "@casetrace/shared";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  ne,
  notExists,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { DbOrTx } from "../../db/client.js";
import { alerts, cases, customers, sarAlerts, sars, users } from "../../db/schema.js";
import { offsetFor } from "../../utils/pagination.js";

const author = alias(users, "author");
const assignee = alias(users, "assignee");
// The case a SAR was opened into, for the alert that names it.
const sarCase = alias(cases, "sar_case");

const alertCount = sql<number>`(SELECT COUNT(*)::int FROM sar_alerts sa WHERE sa.sar_id = sars.id)`;

const sarColumns = {
  id: sars.id,
  status: sars.status,
  source: sars.source,
  priority: sars.priority,
  summary: sars.summary,
  who: sars.who,
  locations: sars.locations,
  reason: sars.reason,
  activity: sars.activity,
  timing: sars.timing,
  method: sars.method,
  authorId: sars.authorId,
  authorName: author.name,
  assigneeId: sars.assigneeId,
  assigneeName: assignee.name,
  caseId: sars.caseId,
  caseOriginAlertId: sarCase.originAlertId,
  createdAt: sars.createdAt,
  updatedAt: sars.updatedAt,
  submittedAt: sars.submittedAt,
  customerId: customers.id,
  customerName: customers.name,
  customerCountry: customers.country,
  customerType: customers.type,
  customerRiskRating: customers.riskRating,
  alertCount,
};

// SARs joined with their customer and the staff named on them.
function selectSars(db: DbOrTx) {
  return db
    .select(sarColumns)
    .from(sars)
    .innerJoin(customers, eq(customers.id, sars.customerId))
    .leftJoin(author, eq(author.id, sars.authorId))
    .leftJoin(assignee, eq(assignee.id, sars.assigneeId))
    .leftJoin(sarCase, eq(sarCase.id, sars.caseId));
}

export type SarRow = Awaited<ReturnType<typeof selectSars>>[number];

// The rows each view may show; unsubmitted drafts are visible only to their author.
function viewFilter({ view }: SarListQuery, userId: number) {
  if (view === "queue") return eq(sars.status, "queued");
  if (view === "todo") {
    return or(
      and(eq(sars.assigneeId, userId), eq(sars.status, "assigned")),
      and(eq(sars.authorId, userId), eq(sars.status, "draft")),
    );
  }
  if (view === "mine") {
    return and(
      or(eq(sars.assigneeId, userId), eq(sars.authorId, userId)),
      ne(sars.status, "discarded"),
    );
  }
  return notInArray(sars.status, ["draft", "discarded"]);
}

// The queue is worked by priority, then oldest first; other views show the latest change first.
export async function listSars(db: DbOrTx, query: SarListQuery, userId: number) {
  const where = and(
    viewFilter(query, userId),
    query.status ? eq(sars.status, query.status) : undefined,
    query.source ? eq(sars.source, query.source) : undefined,
  );
  const order =
    query.view === "queue"
      ? [desc(sars.priority), asc(sars.submittedAt), asc(sars.id)]
      : [desc(sars.updatedAt), desc(sars.id)];
  const [rows, [totals]] = await Promise.all([
    selectSars(db)
      .where(where)
      .orderBy(...order)
      .limit(query.pageSize)
      .offset(offsetFor(query)),
    db.select({ total: count() }).from(sars).where(where),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

export async function findSar(db: DbOrTx, id: number) {
  const [row] = await selectSars(db).where(eq(sars.id, id)).limit(1);
  return row;
}

export function listSarsInCase(db: DbOrTx, caseId: number) {
  return selectSars(db).where(eq(sars.caseId, caseId)).orderBy(asc(sars.submittedAt), asc(sars.id));
}

export async function findSarCustomer(db: DbOrTx, id: number): Promise<number | undefined> {
  const [row] = await db.select({ customerId: sars.customerId }).from(sars).where(eq(sars.id, id));
  return row?.customerId;
}

// Locks the SAR row until the transaction ends.
export async function lockSarRow(db: DbOrTx, id: number) {
  const [row] = await db.select().from(sars).where(eq(sars.id, id)).for("update");
  return row;
}

export type LockedSar = NonNullable<Awaited<ReturnType<typeof lockSarRow>>>;

const customerCase = alias(cases, "customer_case");

// The next queued SAR nobody else is taking: highest priority, then the longest waiting. A SAR
// whose customer has an open case owned by another analyst is left for that case's owner.
export async function lockNextQueued(db: DbOrTx, userId: number) {
  const ownedElsewhere = db
    .select({ id: customerCase.id })
    .from(customerCase)
    .where(
      and(
        eq(customerCase.customerId, sars.customerId),
        notInArray(customerCase.status, ["closed_reviewed", "closed_escalated"]),
        ne(customerCase.assigneeId, userId),
      ),
    );
  const [row] = await db
    .select()
    .from(sars)
    .where(and(eq(sars.status, "queued"), notExists(ownedElsewhere)))
    .orderBy(desc(sars.priority), asc(sars.submittedAt), asc(sars.id))
    .limit(1)
    .for("update", { skipLocked: true });
  return row;
}

// Filed SARs of the customer that no case has taken in yet, oldest first.
export async function listWaitingSarIds(db: DbOrTx, customerId: number): Promise<number[]> {
  const rows = await db
    .select({ id: sars.id })
    .from(sars)
    .where(and(eq(sars.customerId, customerId), inArray(sars.status, ["queued", "assigned"])))
    .orderBy(asc(sars.id));
  return rows.map((r) => r.id);
}

// Other filed SARs of the customer that have not been opened yet.
export function lockPendingSars(db: DbOrTx, customerId: number, exceptId: number) {
  return db
    .select({ id: sars.id, status: sars.status, assigneeId: sars.assigneeId })
    .from(sars)
    .where(
      and(
        eq(sars.customerId, customerId),
        ne(sars.id, exceptId),
        inArray(sars.status, ["queued", "assigned"]),
      ),
    )
    .orderBy(asc(sars.id))
    .for("update");
}

export async function findDraft(
  db: DbOrTx,
  draft: { authorId: number; customerId: number; source: LockedSar["source"] },
) {
  const [row] = await db
    .select()
    .from(sars)
    .where(
      and(
        eq(sars.authorId, draft.authorId),
        eq(sars.customerId, draft.customerId),
        eq(sars.source, draft.source),
        eq(sars.status, "draft"),
      ),
    )
    .limit(1);
  return row;
}

export async function insertSar(db: DbOrTx, values: typeof sars.$inferInsert): Promise<number> {
  const [row] = await db.insert(sars).values(values).returning({ id: sars.id });
  if (!row) throw new Error("SAR was not created");
  return row.id;
}

export async function updateSar(
  db: DbOrTx,
  id: number,
  changes: Partial<typeof sars.$inferInsert>,
): Promise<void> {
  await db
    .update(sars)
    .set({ ...changes, updatedAt: new Date() })
    .where(eq(sars.id, id));
}

export async function linkSarAlerts(db: DbOrTx, sarId: number, alertIds: number[]) {
  if (!alertIds.length) return;
  await db
    .insert(sarAlerts)
    .values(alertIds.map((alertId) => ({ sarId, alertId })))
    .onConflictDoNothing();
}

export async function unlinkSarAlerts(db: DbOrTx, sarId: number): Promise<void> {
  await db.delete(sarAlerts).where(eq(sarAlerts.sarId, sarId));
}

export async function unlinkSarAlert(db: DbOrTx, sarId: number, alertId: number) {
  const removed = await db
    .delete(sarAlerts)
    .where(and(eq(sarAlerts.sarId, sarId), eq(sarAlerts.alertId, alertId)))
    .returning({ alertId: sarAlerts.alertId });
  return removed.length > 0;
}

export async function listSarAlertIds(db: DbOrTx, sarId: number): Promise<number[]> {
  const rows = await db
    .select({ alertId: sarAlerts.alertId })
    .from(sarAlerts)
    .where(eq(sarAlerts.sarId, sarId))
    .orderBy(asc(sarAlerts.alertId));
  return rows.map((r) => r.alertId);
}

// The filed SAR that escalated an alert, if any.
export async function findSarIdForAlert(db: DbOrTx, alertId: number): Promise<number | null> {
  const [row] = await db
    .select({ sarId: sars.id })
    .from(sarAlerts)
    .innerJoin(sars, eq(sars.id, sarAlerts.sarId))
    .innerJoin(alerts, eq(alerts.id, sarAlerts.alertId))
    .where(
      and(
        eq(sarAlerts.alertId, alertId),
        eq(alerts.status, "escalated"),
        notInArray(sars.status, ["draft", "discarded"]),
      ),
    )
    .limit(1);
  return row?.sarId ?? null;
}

// The SARs a case investigates, reduced to what a submission keeps.
export function listCaseSarSummaries(db: DbOrTx, caseId: number) {
  return db
    .select({ id: sars.id, summary: sars.summary })
    .from(sars)
    .where(eq(sars.caseId, caseId))
    .orderBy(asc(sars.id));
}
