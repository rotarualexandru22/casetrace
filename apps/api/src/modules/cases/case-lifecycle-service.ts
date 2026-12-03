import type {
  CaseDetail,
  CaseNoteRequest,
  ChangePriorityRequest,
  CreateCaseRequest,
  SubmitCaseRequest,
} from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { lockAlerts, updateAlert } from "../alerts/alert-repository.js";
import { recordAudit } from "../audit/audit-service.js";
import { changeCase, moveCase } from "./case-change.js";
import { higherPriority, priorityForScore, slaDueAt } from "./case-policy.js";
import {
  findOpenCase,
  insertCase,
  insertNote,
  linkAlerts,
  lockCustomer,
  updateCase,
} from "./case-repository.js";
import { getCaseDetail } from "./case-service.js";
import { WORKABLE_STATUSES } from "./case-workflow.js";

const conflict = (code: string, message: string) => new HttpError(409, code, message);

// Locks the alerts and checks that the analyst owns all of them and that they share a customer.
async function claimAlerts(tx: DbOrTx, alertIds: number[], userId: number) {
  const found = await lockAlerts(tx, alertIds);
  const [first] = found;
  if (!first || found.length !== alertIds.length) throw HttpError.notFound("Alert not found.");
  if (found.some((a) => a.status !== "in_review" || a.assigneeId !== userId)) {
    throw conflict("not_alert_owner", "Every alert must be assigned to you and still in review.");
  }
  if (found.some((a) => a.customerId !== first.customerId)) {
    throw conflict("mixed_customers", "All alerts in a case must belong to the same customer.");
  }
  return {
    customerId: first.customerId,
    highestScore: Math.max(...found.map((a) => a.score)),
  };
}

// Links claimed alerts to the case, marks them escalated and audits each one.
async function escalate(tx: DbOrTx, caseId: number, alertIds: number[], userId: number) {
  await linkAlerts(tx, caseId, alertIds);
  for (const alertId of alertIds) {
    await updateAlert(tx, alertId, { status: "escalated" });
    await recordAudit(tx, {
      actorId: userId,
      action: "alert.escalated",
      entityType: "alert",
      entityId: alertId,
      before: { status: "in_review" },
      after: { status: "escalated", caseId },
    });
  }
}

// Writes a note together with its audit entry.
async function saveNote(
  tx: DbOrTx,
  note: { caseId: number; authorId: number; body: string },
): Promise<void> {
  const noteId = await insertNote(tx, note);
  await recordAudit(tx, {
    actorId: note.authorId,
    action: "case.note_added",
    entityType: "case",
    entityId: note.caseId,
    after: { noteId, body: note.body },
  });
}

// Opens a case from the analyst's own alerts; priority and due date follow the highest score.
export async function createCase(
  ctx: AppContext,
  userId: number,
  { alertIds }: CreateCaseRequest,
): Promise<CaseDetail> {
  const caseId = await ctx.db.transaction(async (tx) => {
    const claimed = await claimAlerts(tx, alertIds, userId);
    await lockCustomer(tx, claimed.customerId);
    const existing = await findOpenCase(tx, claimed.customerId);
    if (existing) {
      throw conflict("case_exists", `This customer already has an open case (#${existing.id}).`);
    }
    const openedAt = new Date();
    const priority = priorityForScore(claimed.highestScore);
    const values = {
      customerId: claimed.customerId,
      assigneeId: userId,
      priority,
      openedAt,
      slaDueAt: slaDueAt(openedAt, priority),
    };
    const id = await insertCase(tx, values);
    await recordAudit(tx, {
      actorId: userId,
      action: "case.created",
      entityType: "case",
      entityId: id,
      after: { ...values, status: "open", alertIds },
    });
    await escalate(tx, id, alertIds, userId);
    return id;
  });
  return getCaseDetail(ctx, caseId);
}

// Adds further alerts of the same customer; a stronger alert raises the priority, never lowers it.
export function addAlerts(
  ctx: AppContext,
  caseId: number,
  userId: number,
  { alertIds }: CreateCaseRequest,
) {
  return changeCase(ctx, { caseId, userId, allowed: WORKABLE_STATUSES }, async (tx, current) => {
    const claimed = await claimAlerts(tx, alertIds, userId);
    if (claimed.customerId !== current.customerId) {
      throw conflict("mixed_customers", "These alerts belong to another customer.");
    }
    const priority = higherPriority(current.priority, priorityForScore(claimed.highestScore));
    const raised = priority !== current.priority;
    const due = raised ? slaDueAt(current.openedAt, priority) : current.slaDueAt;
    await updateCase(tx, caseId, { priority, slaDueAt: due });
    await recordAudit(tx, {
      actorId: userId,
      action: "case.alerts_added",
      entityType: "case",
      entityId: caseId,
      before: { priority: current.priority, slaDueAt: current.slaDueAt },
      after: { priority, slaDueAt: due, alertIds },
    });
    await escalate(tx, caseId, alertIds, userId);
  });
}

export function startCase(ctx: AppContext, caseId: number, userId: number) {
  return changeCase(ctx, { caseId, userId, allowed: ["open"] }, (tx, current) =>
    moveCase(tx, current, "in_progress", { actorId: userId, action: "case.started" }),
  );
}

// Overrides the priority with a reason and recalculates the due date from the opening date.
export function changePriority(
  ctx: AppContext,
  caseId: number,
  userId: number,
  { priority, reason }: ChangePriorityRequest,
) {
  return changeCase(ctx, { caseId, userId, allowed: WORKABLE_STATUSES }, async (tx, current) => {
    if (priority === current.priority) {
      throw conflict("same_priority", "The case already has this priority.");
    }
    const due = slaDueAt(current.openedAt, priority);
    await updateCase(tx, caseId, { priority, slaDueAt: due });
    await recordAudit(tx, {
      actorId: userId,
      action: "case.priority_changed",
      entityType: "case",
      entityId: caseId,
      before: { priority: current.priority, slaDueAt: current.slaDueAt },
      after: { priority, slaDueAt: due, reason },
    });
  });
}

export function addNote(
  ctx: AppContext,
  caseId: number,
  userId: number,
  { body }: CaseNoteRequest,
) {
  return changeCase(ctx, { caseId, userId, allowed: WORKABLE_STATUSES }, (tx) =>
    saveNote(tx, { caseId, authorId: userId, body }),
  );
}

// Hands the investigation to QA; the analyst's summary is kept as a note.
export function submitToQa(
  ctx: AppContext,
  caseId: number,
  userId: number,
  { summary }: SubmitCaseRequest,
) {
  return changeCase(ctx, { caseId, userId, allowed: ["in_progress"] }, async (tx, current) => {
    await saveNote(tx, { caseId, authorId: userId, body: `Submitted to QA: ${summary}` });
    await moveCase(tx, current, "pending_qa", { actorId: userId, action: "case.submitted_to_qa" });
  });
}
