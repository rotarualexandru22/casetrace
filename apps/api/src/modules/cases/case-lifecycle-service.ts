import type {
  AddCaseAlertsRequest,
  CaseNoteRequest,
  ChangePriorityRequest,
  SubmitCaseRequest,
} from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { claimAlerts, escalateAlerts } from "../alerts/alert-escalation.js";
import { recordAudit } from "../audit/audit-service.js";
import { changeCase, moveCase } from "./case-change.js";
import { higherPriority, priorityForScore, slaDueAt } from "./case-policy.js";
import { insertNote, linkAlerts, updateCase } from "./case-repository.js";
import { WORKABLE_STATUSES } from "./case-workflow.js";

const conflict = (code: string, message: string) => new HttpError(409, code, message);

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

// Adds further alerts of the same customer; a stronger alert raises the priority, never lowers it.
export function addAlerts(
  ctx: AppContext,
  caseId: number,
  userId: number,
  { alertIds }: AddCaseAlertsRequest,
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
    await linkAlerts(tx, caseId, alertIds);
    await escalateAlerts(tx, alertIds, userId, { caseId });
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
