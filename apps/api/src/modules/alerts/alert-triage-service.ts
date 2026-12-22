import type { AlertDetail, CloseAlertRequest } from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { lockCustomer } from "../cases/case-repository.js";
import { lockOpenCase, placeAlertInCase } from "./alert-case.js";
import { findAlertCustomerId, findUserName, lockAlert, updateAlert } from "./alert-repository.js";
import { getAlertDetail } from "./alert-service.js";

type LockedAlert = NonNullable<Awaited<ReturnType<typeof lockAlert>>>;

const conflict = (code: string, message: string) => new HttpError(409, code, message);

// Refuses an alert that is missing or already closed or escalated.
function requireChangeable(alert: LockedAlert | undefined): LockedAlert {
  if (!alert) throw HttpError.notFound("Alert not found.");
  if (alert.status === "closed_false_positive" || alert.status === "escalated") {
    throw conflict("alert_closed", "This alert can no longer be changed.");
  }
  return alert;
}

// Runs one triage change on a locked alert, then returns the alert as it now stands.
async function changeAlert(
  ctx: AppContext,
  alertId: number,
  change: (tx: DbOrTx, alert: LockedAlert) => Promise<void>,
): Promise<AlertDetail> {
  await ctx.db.transaction(async (tx) => {
    await change(tx, requireChangeable(await lockAlert(tx, alertId)));
  });
  return getAlertDetail(ctx, alertId);
}

// Runs a change that ends with the alert in a case. Locks the customer, then its open case, then
// the alert, the order SAR and case flows use, so concurrent requests queue instead of deadlocking.
// `take` returns false when there is nothing to do.
async function changeIntoCase(
  ctx: AppContext,
  alertId: number,
  userId: number,
  take: (tx: DbOrTx, alert: LockedAlert) => boolean | Promise<boolean>,
): Promise<AlertDetail> {
  const customerId = await findAlertCustomerId(ctx.db, alertId);
  if (customerId === undefined) throw HttpError.notFound("Alert not found.");
  await ctx.db.transaction(async (tx) => {
    // Two alerts of one customer placed at once must end in one case.
    await lockCustomer(tx, customerId);
    const open = await lockOpenCase(tx, customerId);
    const alert = requireChangeable(await lockAlert(tx, alertId));
    if (!(await take(tx, alert))) return;
    await placeAlertInCase(tx, { id: alertId, customerId, score: alert.score }, userId, open);
  });
  return getAlertDetail(ctx, alertId);
}

// Only the analyst who owns the alert may release or close it.
function requireOwner(alert: LockedAlert, userId: number): void {
  if (alert.status !== "in_review" || alert.assigneeId !== userId) {
    throw conflict("not_alert_owner", "Assign the alert to yourself first.");
  }
}

// Takes an unreviewed alert and puts it into a case in the same step; repeating it on your own
// alert changes nothing (an older alert still in review is opened with `openAlertAsCase`).
export function assignAlert(ctx: AppContext, alertId: number, userId: number) {
  return changeIntoCase(ctx, alertId, userId, async (tx, alert) => {
    if (alert.assigneeId === userId) return false;
    if (alert.assigneeId !== null) {
      const owner = (await findUserName(tx, alert.assigneeId)) ?? "another analyst";
      throw conflict("alert_taken", `This alert is already assigned to ${owner}.`);
    }
    const after = { status: "in_review" as const, assigneeId: userId };
    await updateAlert(tx, alertId, after);
    await recordAudit(tx, {
      actorId: userId,
      action: "alert.assigned",
      entityType: "alert",
      entityId: alertId,
      before: alert,
      after,
    });
    return true;
  });
}

// Opens a case for an alert in review that its owner holds outside any case.
export function openAlertAsCase(ctx: AppContext, alertId: number, userId: number) {
  return changeIntoCase(ctx, alertId, userId, (_tx, alert) => {
    requireOwner(alert, userId);
    return true;
  });
}

// Returns the alert to the unreviewed queue.
export function releaseAlert(ctx: AppContext, alertId: number, userId: number) {
  return changeAlert(ctx, alertId, async (tx, alert) => {
    requireOwner(alert, userId);
    const after = { status: "open" as const, assigneeId: null };
    await updateAlert(tx, alertId, after);
    await recordAudit(tx, {
      actorId: userId,
      action: "alert.released",
      entityType: "alert",
      entityId: alertId,
      before: alert,
      after,
    });
  });
}

// Clears the alert as a false positive, keeping the reason, the note, who and when.
export function closeAlert(
  ctx: AppContext,
  alertId: number,
  userId: number,
  request: CloseAlertRequest,
) {
  return changeAlert(ctx, alertId, async (tx, alert) => {
    // Obvious noise can be cleared without taking the alert; an owned alert only by its owner.
    const unclaimed = alert.status === "open" && alert.assigneeId === null;
    if (!unclaimed) requireOwner(alert, userId);
    const closure = { closedReason: request.reason, closedNote: request.note };
    await updateAlert(tx, alertId, {
      status: "closed_false_positive",
      ...closure,
      closedById: userId,
      closedAt: new Date(),
    });
    await recordAudit(tx, {
      actorId: userId,
      action: "alert.closed_false_positive",
      entityType: "alert",
      entityId: alertId,
      before: alert,
      after: { status: "closed_false_positive", assigneeId: alert.assigneeId, ...closure },
    });
  });
}
