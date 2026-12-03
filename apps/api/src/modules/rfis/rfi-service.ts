import type {
  Rfi,
  RfiActivity,
  RfiDecisionRequest,
  RfiReminderRequest,
  RfiResponseRequest,
  SendRfiRequest,
} from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { changeCase, moveCase } from "../cases/case-change.js";
import { findCaseCustomer } from "../cases/case-repository.js";
import { toTransaction } from "../transactions/transaction-service.js";
import { changeRfi, saveRfi, type RfiTarget } from "./rfi-change.js";
import {
  finalReminderDueAt,
  firstReminderDueAt,
  isOverdue,
  responseDueAt,
  rfiStage,
} from "./rfi-policy.js";
import {
  findActivityAfterFlags,
  findActivitySince,
  findRfi,
  insertRfi,
  type RfiRow,
} from "./rfi-repository.js";

const conflict = (code: string, message: string) => new HttpError(409, code, message);

export function toRfi(row: RfiRow, now: Date): Rfi {
  const { caseId: _caseId, createdAt: _createdAt, ...rfi } = row;
  return {
    ...rfi,
    sentAt: row.sentAt.toISOString(),
    dueAt: row.dueAt.toISOString(),
    firstReminderDueAt: firstReminderDueAt(row.sentAt).toISOString(),
    firstReminderAt: row.firstReminderAt?.toISOString() ?? null,
    finalReminderDueAt: finalReminderDueAt(row.sentAt).toISOString(),
    finalReminderAt: row.finalReminderAt?.toISOString() ?? null,
    respondedAt: row.respondedAt?.toISOString() ?? null,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    stage: rfiStage(row, now),
    overdue: isOverdue(row, now),
  };
}

// Records the questions put to the customer and parks the case until the RFI is decided.
export function sendRfi(
  ctx: AppContext,
  caseId: number,
  userId: number,
  { questions }: SendRfiRequest,
) {
  return changeCase(ctx, { caseId, userId, allowed: ["in_progress"] }, async (tx, current) => {
    const sentAt = new Date();
    const values = { caseId, sentById: userId, questions, sentAt, dueAt: responseDueAt(sentAt) };
    const rfiId = await insertRfi(tx, values);
    await recordAudit(tx, {
      actorId: userId,
      action: "case.rfi_sent",
      entityType: "case",
      entityId: caseId,
      after: { rfiId, questions, sentAt, dueAt: values.dueAt },
    });
    await moveCase(tx, current, "pending_rfi", { actorId: userId, action: "case.awaiting_rfi" });
  });
}

// Logs that the due reminder was made; nothing is emailed.
export function recordReminder(ctx: AppContext, target: RfiTarget, request: RfiReminderRequest) {
  return changeRfi(ctx, target, async (context) => {
    // Naming the reminder stops a repeated click from also recording the next one.
    if (context.stage !== `${request.reminder}_reminder_due`) {
      throw conflict("reminder_not_due", "That reminder is not due.");
    }
    const column = request.reminder === "first" ? "firstReminderAt" : "finalReminderAt";
    await saveRfi(context, target.userId, "case.rfi_reminder_recorded", { [column]: context.now });
  });
}

export function recordResponse(
  ctx: AppContext,
  target: RfiTarget,
  { response }: RfiResponseRequest,
) {
  return changeRfi(ctx, target, async (context) => {
    if (context.stage === "reply_received") {
      throw conflict("reply_exists", "A reply is already recorded.");
    }
    await saveRfi(context, target.userId, "case.rfi_response_recorded", {
      response,
      respondedAt: context.now,
    });
  });
}

// Closes the RFI and returns the case to the analyst's investigation.
export function decideRfi(ctx: AppContext, target: RfiTarget, request: RfiDecisionRequest) {
  return changeRfi(ctx, target, async (context) => {
    if (request.outcome === "no_response") {
      if (context.stage !== "decision_due") {
        throw conflict(
          "decision_not_due",
          "No response can only be recorded after both reminders, once the due date has passed.",
        );
      }
    } else if (context.stage !== "reply_received") {
      throw conflict("reply_missing", "Record the customer's reply first.");
    }
    await saveRfi(context, target.userId, "case.rfi_decided", {
      outcome: request.outcome,
      decisionComment: request.comment,
      decidedById: target.userId,
      decidedAt: context.now,
    });
    await moveCase(context.tx, context.current, "in_progress", {
      actorId: target.userId,
      action: "case.rfi_closed",
    });
  });
}

// What happened on the customer's accounts since the RFI went out.
export async function getRfiActivity(
  ctx: AppContext,
  { caseId, rfiId }: RfiTarget,
): Promise<RfiActivity> {
  const [rfi, customerId] = await Promise.all([
    findRfi(ctx.db, caseId, rfiId),
    findCaseCustomer(ctx.db, caseId),
  ]);
  if (!rfi || customerId === undefined) throw HttpError.notFound("RFI not found.");
  const since = await findActivitySince(
    ctx.db,
    { caseId, customerId },
    { booked: rfi.sentAt, raised: rfi.createdAt },
  );
  const sinceRfi = since.rows.length > 0;
  // The synthetic data stops at a fixed date, so an empty window falls back to the flagged period.
  const rows = sinceRfi ? since.rows : await findActivityAfterFlags(ctx.db, caseId, customerId);
  return {
    since: rfi.sentAt.toISOString(),
    transactionCount: since.transactionCount,
    alertCount: since.alertCount,
    transactions: rows.map(toTransaction),
    sinceRfi,
  };
}
