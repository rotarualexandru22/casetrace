import type {
  CaseDetail,
  CaseListQuery,
  CaseSummary,
  CaseTransaction,
  CaseTransactionQuery,
  Paginated,
} from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { offsetFor, toPage } from "../../utils/pagination.js";
import { listAlertsInCase } from "../alerts/alert-repository.js";
import { toSummary as toAlertSummary } from "../alerts/alert-service.js";
import { getCustomerDetail } from "../customers/customer-service.js";
import { rfiStage } from "../rfis/rfi-policy.js";
import { listCaseRfis } from "../rfis/rfi-repository.js";
import { toRfi } from "../rfis/rfi-service.js";
import { toTransaction } from "../transactions/transaction-service.js";
import {
  countCases,
  listCaseTransactions,
  listFlags,
  listNotes,
  selectCaseAgeing,
  type CaseRow,
} from "./case-repository.js";

// The stage of the RFI joined onto a list row, or null when none is awaiting a decision.
function openRfiStage(row: CaseRow, now: Date) {
  if (!row.rfi_sent_at || !row.rfi_due_at) return null;
  return rfiStage(
    {
      sentAt: row.rfi_sent_at,
      dueAt: row.rfi_due_at,
      firstReminderAt: row.rfi_first_reminder_at,
      finalReminderAt: row.rfi_final_reminder_at,
      respondedAt: row.rfi_responded_at,
      outcome: null,
    },
    now,
  );
}

function toCaseSummary(row: CaseRow, now: Date): CaseSummary {
  return {
    id: row.id,
    originAlertId: row.origin_alert_id,
    status: row.status,
    priority: row.priority,
    assigneeId: row.assignee_id,
    assigneeName: row.assignee_name,
    customer: {
      id: row.customer_id,
      name: row.customer_name,
      country: row.customer_country,
      type: row.customer_type,
      riskRating: row.customer_risk_rating,
    },
    alertCount: row.alert_count,
    highestScore: row.highest_score,
    openedAt: row.opened_at.toISOString(),
    slaDueAt: row.sla_due_at.toISOString(),
    daysOpen: row.days_open,
    slaBreached: row.sla_breached,
    returned: row.returned,
    rfiStage: openRfiStage(row, now),
  };
}

export async function getCasePage(
  ctx: AppContext,
  query: CaseListQuery,
  userId: number,
): Promise<Paginated<CaseSummary>> {
  const now = new Date();
  const [rows, total] = await Promise.all([
    selectCaseAgeing(ctx.db, query, userId, now, {
      limit: query.pageSize,
      offset: offsetFor(query),
    }),
    countCases(ctx.db, query, userId, now),
  ]);
  const data = rows.map((row) => toCaseSummary(row, now));
  return toPage(data, total, query);
}

async function requireCaseRow(ctx: AppContext, caseId: number, now: Date) {
  const [row] = await selectCaseAgeing(ctx.db, { id: caseId }, 0, now, { limit: 1, offset: 0 });
  if (!row) throw HttpError.notFound("Case not found.");
  return row;
}

// Everything shown on the case page apart from the transaction timeline.
export async function getCaseDetail(ctx: AppContext, caseId: number): Promise<CaseDetail> {
  const now = new Date();
  const row = await requireCaseRow(ctx, caseId, now);
  const [profile, alerts, notes, rfis] = await Promise.all([
    getCustomerDetail(ctx, row.customer_id),
    listAlertsInCase(ctx.db, caseId),
    listNotes(ctx.db, caseId),
    listCaseRfis(ctx.db, caseId),
  ]);
  return {
    ...toCaseSummary(row, now),
    profile,
    alerts: alerts.map(toAlertSummary),
    notes: notes.map((note) => ({ ...note, createdAt: note.createdAt.toISOString() })),
    rfis: rfis.map((rfi) => toRfi(rfi, now)),
  };
}

export async function getCaseTransactions(
  ctx: AppContext,
  caseId: number,
  query: CaseTransactionQuery,
): Promise<Paginated<CaseTransaction>> {
  const row = await requireCaseRow(ctx, caseId, new Date());
  const target = { caseId, customerId: row.customer_id };
  const { rows, total } = await listCaseTransactions(ctx.db, target, query);
  const ids = rows.map((r) => r.id);
  const flags = ids.length ? await listFlags(ctx.db, caseId, ids) : [];
  const data = rows.map((r) => ({
    ...toTransaction(r),
    alertIds: flags.filter((f) => f.transactionId === r.id).map((f) => f.alertId),
  }));
  return toPage(data, total, query);
}
