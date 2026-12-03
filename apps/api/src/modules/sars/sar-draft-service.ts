import type {
  CreateSarRequest,
  CustomerDetail,
  SaveSarRequest,
  SessionUser,
  SubmitSarRequest,
} from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { claimAlerts, escalateAlerts } from "../alerts/alert-escalation.js";
import { listAlertsInSar, listAlertTransactions } from "../alerts/alert-repository.js";
import { toSummary as toAlertSummary } from "../alerts/alert-service.js";
import { recordAudit } from "../audit/audit-service.js";
import { priorityForScore } from "../cases/case-policy.js";
import { findOpenCase, lockCustomer } from "../cases/case-repository.js";
import { getCustomerDetail } from "../customers/customer-service.js";
import { listRecentTransactions } from "../transactions/transaction-repository.js";
import { toTransaction } from "../transactions/transaction-service.js";
import { lockSar, sarConflict } from "./sar-change.js";
import { prefillSections } from "./sar-prefill.js";
import {
  findDraft,
  insertSar,
  linkSarAlerts,
  listSarAlertIds,
  unlinkSarAlerts,
  updateSar,
  type LockedSar,
} from "./sar-repository.js";
import { getSarDetail } from "./sar-service.js";

// Transactions read to prefill a SAR that has no alerts.
const RECENT_TRANSACTIONS = 100;

// Fills the factual sections of a new draft from its alerts, or from recent activity without any.
async function prefillDraft(tx: DbOrTx, sarId: number, profile: CustomerDetail) {
  const alerts = (await listAlertsInSar(tx, sarId)).map(toAlertSummary);
  const rows = [];
  for (const alert of alerts) rows.push(...(await listAlertTransactions(tx, alert.id)));
  if (!alerts.length) {
    rows.push(...(await listRecentTransactions(tx, profile.id, RECENT_TRANSACTIONS)));
  }
  const sections = prefillSections(
    profile,
    rows.map(toTransaction),
    alerts.map((a) => ({
      id: a.id,
      ruleName: a.rule.name,
      summary: a.summary,
      periodStart: new Date(a.periodStart),
      periodEnd: new Date(a.periodEnd),
    })),
  );
  await updateSar(tx, sarId, sections);
}

// Analysts raise SARs as themselves; admins record referrals from elsewhere, without alerts.
function sourceFor(user: SessionUser, request: CreateSarRequest) {
  if (user.role === "analyst") {
    if (request.source) throw HttpError.badRequest("Analysts raise SARs under their own name.");
    return "analyst" as const;
  }
  if (!request.source) throw HttpError.badRequest("Choose where the referral came from.");
  if (request.alertIds.length) throw HttpError.badRequest("A referral cannot take alerts.");
  return request.source;
}

// Starts a draft, or adds the alerts to the draft this author already has for the customer.
export async function createDraft(ctx: AppContext, user: SessionUser, request: CreateSarRequest) {
  const { customerId, alertIds } = request;
  const source = sourceFor(user, request);
  const profile = await getCustomerDetail(ctx, customerId);
  const result = await ctx.db.transaction(async (tx) => {
    await lockCustomer(tx, customerId);
    if (alertIds.length) {
      const claimed = await claimAlerts(tx, alertIds, user.id);
      if (claimed.customerId !== customerId) {
        throw sarConflict("mixed_customers", "These alerts belong to another customer.");
      }
    }
    const existing = await findDraft(tx, user.id, customerId);
    if (existing) {
      await linkSarAlerts(tx, existing.id, alertIds);
      return { id: existing.id, created: false };
    }
    const id = await insertSar(tx, { customerId, source, authorId: user.id });
    await linkSarAlerts(tx, id, alertIds);
    await prefillDraft(tx, id, profile);
    await recordAudit(tx, {
      actorId: user.id,
      action: "sar.created",
      entityType: "sar",
      entityId: id,
      after: { customerId, source, alertIds },
    });
    return { id, created: true };
  });
  return { created: result.created, sar: await getSarDetail(ctx, result.id, user.id) };
}

// Locks a draft for its author.
async function lockDraft(tx: DbOrTx, sarId: number, userId: number): Promise<LockedSar> {
  const sar = await lockSar(tx, sarId);
  if (sar.authorId !== userId) {
    throw sarConflict("not_sar_author", "Only the author can change this SAR.");
  }
  if (sar.status !== "draft") {
    throw sarConflict("sar_not_draft", "A SAR cannot be changed once it is filed.");
  }
  return sar;
}

export async function saveDraft(
  ctx: AppContext,
  sarId: number,
  userId: number,
  { sections, priority }: SaveSarRequest,
) {
  await ctx.db.transaction(async (tx) => {
    await lockDraft(tx, sarId, userId);
    await updateSar(tx, sarId, { ...sections, priority });
    await recordAudit(tx, {
      actorId: userId,
      action: "sar.saved",
      entityType: "sar",
      entityId: sarId,
      after: { priority },
    });
  });
  return getSarDetail(ctx, sarId, userId);
}

export async function discardDraft(ctx: AppContext, sarId: number, userId: number) {
  await ctx.db.transaction(async (tx) => {
    await lockDraft(tx, sarId, userId);
    await unlinkSarAlerts(tx, sarId);
    await updateSar(tx, sarId, { status: "discarded" });
    await recordAudit(tx, {
      actorId: userId,
      action: "sar.discarded",
      entityType: "sar",
      entityId: sarId,
    });
  });
}

// Files the SAR: its alerts become escalated and it is taken by the author or queued.
// A customer with an open case sends the SAR straight to that case's owner.
export async function submitSar(
  ctx: AppContext,
  sarId: number,
  user: SessionUser,
  { sections, priority, destination }: SubmitSarRequest,
) {
  if (destination === "me" && user.role !== "analyst") {
    throw HttpError.badRequest("Only an analyst can take a SAR.");
  }
  await ctx.db.transaction(async (tx) => {
    const sar = await lockDraft(tx, sarId, user.id);
    const alertIds = await listSarAlertIds(tx, sarId);
    const claimed = alertIds.length ? await claimAlerts(tx, alertIds, user.id) : null;
    const openCase = await findOpenCase(tx, sar.customerId);
    const assigneeId = openCase?.assigneeId ?? (destination === "me" ? user.id : null);
    const filed = {
      status: assigneeId === null ? ("queued" as const) : ("assigned" as const),
      priority: claimed ? priorityForScore(claimed.highestScore) : priority,
      assigneeId,
      submittedAt: new Date(),
    };
    await updateSar(tx, sarId, { ...sections, ...filed });
    await recordAudit(tx, {
      actorId: user.id,
      action: "sar.submitted",
      entityType: "sar",
      entityId: sarId,
      before: { status: "draft" },
      after: { ...filed, sections, alertIds },
    });
    await escalateAlerts(tx, alertIds, user.id, { sarId });
  });
  return getSarDetail(ctx, sarId, user.id);
}
