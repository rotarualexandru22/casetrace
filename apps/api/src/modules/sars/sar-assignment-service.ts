import type { DbOrTx } from "../../db/client.js";
import { refillQueue } from "../../db/seed/referrals.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { higherPriority, slaDueAt } from "../cases/case-policy.js";
import {
  findOpenCase,
  insertCase,
  linkAlerts,
  lockCase,
  updateCase,
} from "../cases/case-repository.js";
import { getCaseDetail } from "../cases/case-service.js";
import { WORKABLE_STATUSES } from "../cases/case-workflow.js";
import { findActiveSessionUser } from "../users/user-repository.js";
import { lockSar, sarConflict } from "./sar-change.js";
import {
  listSarAlertIds,
  lockNextQueued,
  lockPendingSars,
  updateSar,
  type LockedSar,
} from "./sar-repository.js";
import { getSarDetail } from "./sar-service.js";

interface Assignment {
  sar: { id: number; status: string; assigneeId: number | null };
  assigneeId: number;
  actorId: number;
  action: string;
}

// Gives an unopened SAR to an analyst and records who moved it.
async function assignTo(tx: DbOrTx, { sar, assigneeId, actorId, action }: Assignment) {
  await updateSar(tx, sar.id, { status: "assigned", assigneeId });
  await recordAudit(tx, {
    actorId,
    action,
    entityType: "sar",
    entityId: sar.id,
    before: { status: sar.status, assigneeId: sar.assigneeId },
    after: { status: "assigned", assigneeId },
  });
}

// A customer's open case keeps their SARs with its owner, so the case can still reach QA.
async function requireCaseOwner(tx: DbOrTx, customerId: number, analystId: number) {
  const openCase = await findOpenCase(tx, customerId);
  if (openCase && openCase.assigneeId !== analystId) {
    throw sarConflict(
      "case_owner_only",
      `This customer has an open case (#${openCase.id}), so the SAR stays with its owner.`,
    );
  }
}

export async function takeSar(ctx: AppContext, sarId: number, userId: number) {
  await ctx.db.transaction(async (tx) => {
    const sar = await lockSar(tx, sarId);
    if (sar.status !== "queued") {
      throw sarConflict("sar_not_queued", "This SAR is no longer waiting in the queue.");
    }
    await requireCaseOwner(tx, sar.customerId, userId);
    await assignTo(tx, { sar, assigneeId: userId, actorId: userId, action: "sar.taken" });
  });
  return getSarDetail(ctx, sarId, userId);
}

// The demo keeps at least this many SARs waiting, so taking the next one always finds work.
export const QUEUE_MINIMUM = 3;

// Takes the next SAR in queue order; two analysts asking at once receive different ones.
export async function takeNextSar(ctx: AppContext, userId: number) {
  // New referrals are stamped now, so anything already waiting is still handed out first. A failed
  // top-up is logged and the take goes on with what is queued.
  try {
    await refillQueue(ctx, QUEUE_MINIMUM);
  } catch (error) {
    ctx.logger.warn({ err: error }, "SAR queue refill failed");
  }
  const sarId = await ctx.db.transaction(async (tx) => {
    const sar = await lockNextQueued(tx, userId);
    if (!sar) throw new HttpError(404, "queue_empty", "The SAR queue is empty.");
    await assignTo(tx, { sar, assigneeId: userId, actorId: userId, action: "sar.taken" });
    return sar.id;
  });
  return getSarDetail(ctx, sarId, userId);
}

// An admin gives a filed, unopened SAR to an analyst.
export async function assignSar(
  ctx: AppContext,
  sarId: number,
  adminId: number,
  assigneeId: number,
) {
  await ctx.db.transaction(async (tx) => {
    const sar = await lockSar(tx, sarId);
    if (sar.status !== "queued" && sar.status !== "assigned") {
      throw sarConflict("sar_not_assignable", "Only a filed, unopened SAR can be assigned.");
    }
    const target = await findActiveSessionUser(tx, assigneeId);
    if (target?.role !== "analyst") throw HttpError.badRequest("Choose an active analyst.");
    await requireCaseOwner(tx, sar.customerId, assigneeId);
    await assignTo(tx, { sar, assigneeId, actorId: adminId, action: "sar.assigned" });
  });
  return getSarDetail(ctx, sarId, adminId);
}

// Adds the SAR to the customer's open case; a stronger SAR raises its priority, never lowers it.
async function joinCase(tx: DbOrTx, caseId: number, sar: LockedSar, userId: number) {
  const current = await lockCase(tx, caseId);
  if (!current) throw HttpError.notFound("Case not found.");
  if (current.assigneeId !== userId) {
    throw sarConflict("not_case_owner", "The customer's open case belongs to another analyst.");
  }
  if (!WORKABLE_STATUSES.includes(current.status)) {
    throw sarConflict("case_with_qa", "The customer's case is with QA and cannot take more SARs.");
  }
  const priority = higherPriority(current.priority, sar.priority);
  const raised = priority !== current.priority;
  const due = raised ? slaDueAt(current.openedAt, priority) : current.slaDueAt;
  await updateCase(tx, caseId, { priority, slaDueAt: due });
  await recordAudit(tx, {
    actorId: userId,
    action: "case.sar_added",
    entityType: "case",
    entityId: caseId,
    before: { priority: current.priority, slaDueAt: current.slaDueAt },
    after: { priority, slaDueAt: due, sarId: sar.id },
  });
  return caseId;
}

async function createCaseFor(tx: DbOrTx, sar: LockedSar, userId: number) {
  const openedAt = new Date();
  const values = {
    customerId: sar.customerId,
    assigneeId: userId,
    priority: sar.priority,
    openedAt,
    slaDueAt: slaDueAt(openedAt, sar.priority),
  };
  const caseId = await insertCase(tx, values);
  await recordAudit(tx, {
    actorId: userId,
    action: "case.created",
    entityType: "case",
    entityId: caseId,
    after: { ...values, status: "open", sarId: sar.id },
  });
  return caseId;
}

// Other waiting SARs of the customer follow the case to its owner.
async function moveWaitingSars(tx: DbOrTx, opened: LockedSar, userId: number) {
  for (const sar of await lockPendingSars(tx, opened.customerId, opened.id)) {
    if (sar.assigneeId === userId) continue;
    await assignTo(tx, {
      sar,
      assigneeId: userId,
      actorId: userId,
      action: "sar.moved_to_case_owner",
    });
  }
}

// Opens the investigation for an assigned SAR, or adds the SAR to the customer's open case.
export async function openCaseFromSar(ctx: AppContext, sarId: number, userId: number) {
  const caseId = await ctx.db.transaction(async (tx) => {
    const sar = await lockSar(tx, sarId);
    if (sar.status !== "assigned" || sar.assigneeId !== userId) {
      throw sarConflict("sar_not_yours", "Take the SAR before opening its case.");
    }
    const openCase = await findOpenCase(tx, sar.customerId);
    const id = openCase
      ? await joinCase(tx, openCase.id, sar, userId)
      : await createCaseFor(tx, sar, userId);
    const alertIds = await listSarAlertIds(tx, sarId);
    if (alertIds.length) await linkAlerts(tx, id, alertIds);
    await updateSar(tx, sarId, { status: "opened", caseId: id });
    await recordAudit(tx, {
      actorId: userId,
      action: "sar.opened",
      entityType: "sar",
      entityId: sarId,
      before: { status: "assigned" },
      after: { status: "opened", caseId: id },
    });
    await moveWaitingSars(tx, sar, userId);
    return id;
  });
  return getCaseDetail(ctx, caseId);
}
