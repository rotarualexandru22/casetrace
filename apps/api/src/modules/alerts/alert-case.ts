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
  lockCustomer,
  updateCase,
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

// Adds the alert to the analyst's open case; a stronger alert raises the priority, never lowers it.
async function joinAlertCase(tx: DbOrTx, caseId: number, alert: OwnedAlert, userId: number) {
  const current = await lockCase(tx, caseId);
  if (!current) throw HttpError.notFound("Case not found.");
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

// Puts an alert the analyst now owns into a case: their open case for the customer, or a new one
// named after the alert. Another analyst's case, or one with QA, refuses it so the whole change
// rolls back and the alert stays where it was. Returns the case id.
export async function placeAlertInCase(
  tx: DbOrTx,
  alert: OwnedAlert,
  userId: number,
): Promise<number> {
  // Two alerts of one customer assigned at once must end in one case.
  await lockCustomer(tx, alert.customerId);
  const open = await findOpenCase(tx, alert.customerId);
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
    await joinAlertCase(tx, caseId, alert, userId);
  }
  await linkAlerts(tx, caseId, [alert.id]);
  await escalateAlerts(tx, [alert.id], userId, { caseId });
  return caseId;
}
