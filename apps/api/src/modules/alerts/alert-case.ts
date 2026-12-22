import { eq } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import { customers } from "../../db/schema.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { higherPriority, priorityForScore, slaDueAt } from "../cases/case-policy.js";
import {
  findOpenCase,
  insertCase,
  linkAlerts,
  lockCase,
  updateCase,
  type LockedCase,
} from "../cases/case-repository.js";
import { WORKABLE_STATUSES } from "../cases/case-workflow.js";
import { escalateAlerts } from "./alert-escalation.js";
import { findUserName } from "./alert-repository.js";

const conflict = (code: string, message: string) => new HttpError(409, code, message);

interface OwnedAlert {
  id: number;
  customerId: number;
  score: number;
}

async function customerName(tx: DbOrTx, customerId: number): Promise<string> {
  const [row] = await tx
    .select({ name: customers.name })
    .from(customers)
    .where(eq(customers.id, customerId));
  return row?.name ?? "This customer";
}

// Opens a case named after the alert, owned by the analyst, with priority and due date from its score.
async function openAlertCase(tx: DbOrTx, alert: OwnedAlert, userId: number): Promise<number> {
  const openedAt = new Date();
  const priority = priorityForScore(alert.score);
  const values = {
    customerId: alert.customerId,
    assigneeId: userId,
    priority,
    openedAt,
    slaDueAt: slaDueAt(openedAt, priority),
    originAlertId: alert.id,
  };
  const caseId = await insertCase(tx, values);
  await recordAudit(tx, {
    actorId: userId,
    action: "case.created",
    entityType: "case",
    entityId: caseId,
    after: { ...values, status: "open" },
  });
  return caseId;
}

const CLOSED_STATUSES: readonly string[] = ["closed_reviewed", "closed_escalated"];

// Locks the customer's open case, so a submission to QA cannot slip between the checks and the
// join. Call it with the customer locked and before locking the alert, the order other flows use.
export async function lockOpenCase(tx: DbOrTx, customerId: number) {
  const open = await findOpenCase(tx, customerId);
  if (!open) return undefined;
  const current = await lockCase(tx, open.id);
  // Closed by QA between the two reads: the customer no longer has an open case.
  return current && !CLOSED_STATUSES.includes(current.status) ? current : undefined;
}

// Adds the alert to the analyst's open case; a stronger alert raises the priority, never lowers it.
async function joinAlertCase(tx: DbOrTx, current: LockedCase, alert: OwnedAlert, userId: number) {
  const caseId = current.id;
  const priority = higherPriority(current.priority, priorityForScore(alert.score));
  const raised = priority !== current.priority;
  const due = raised ? slaDueAt(current.openedAt, priority) : current.slaDueAt;
  await updateCase(tx, caseId, { priority, slaDueAt: due });
  await recordAudit(tx, {
    actorId: userId,
    action: "case.alerts_added",
    entityType: "case",
    entityId: caseId,
    before: { priority: current.priority, slaDueAt: current.slaDueAt },
    after: { priority, slaDueAt: due, alertIds: [alert.id] },
  });
}

// Puts an alert the analyst now owns into the customer's open case, locked by `lockOpenCase`, or a
// new one named after the alert. Another analyst's case, or one with QA, refuses it so the whole
// change rolls back and the alert stays where it was. Returns the case id.
export async function placeAlertInCase(
  tx: DbOrTx,
  alert: OwnedAlert,
  userId: number,
  open: LockedCase | undefined,
): Promise<number> {
  let caseId: number;
  if (!open) {
    caseId = await openAlertCase(tx, alert, userId);
  } else if (open.assigneeId !== userId) {
    const owner = (await findUserName(tx, open.assigneeId)) ?? "another analyst";
    throw conflict(
      "customer_case_owned",
      `${await customerName(tx, alert.customerId)} has an open case owned by ${owner}.`,
    );
  } else if (!WORKABLE_STATUSES.includes(open.status)) {
    throw conflict(
      "case_with_qa",
      "This customer's case is with QA and cannot take more alerts until it comes back.",
    );
  } else {
    caseId = open.id;
    await joinAlertCase(tx, open, alert, userId);
  }
  await linkAlerts(tx, caseId, [alert.id]);
  await escalateAlerts(tx, [alert.id], userId, { caseId });
  return caseId;
}
