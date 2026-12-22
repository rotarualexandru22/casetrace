import {
  alertDetailSchema,
  type AlertDetail,
  type AlertListQuery,
  type AlertSummary,
  type Paginated,
} from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { toPage } from "../../utils/pagination.js";
import { findCaseForAlert, findOpenCase } from "../cases/case-repository.js";
import { WORKABLE_STATUSES } from "../cases/case-workflow.js";
import { findSarIdForAlert } from "../sars/sar-repository.js";
import { toTransaction } from "../transactions/transaction-service.js";
import { findAlert, listAlerts, listAlertTransactions, type AlertRow } from "./alert-repository.js";

const evidenceSchema = alertDetailSchema.shape.evidence;

export function toSummary(row: AlertRow): AlertSummary {
  return {
    id: row.id,
    score: row.score,
    status: row.status,
    assigneeId: row.assigneeId,
    assigneeName: row.assigneeName,
    summary: evidenceSchema.parse(row.evidence).summary,
    periodStart: row.periodStart.toISOString(),
    periodEnd: row.periodEnd.toISOString(),
    createdAt: row.createdAt.toISOString(),
    rule: {
      code: row.ruleCode,
      name: row.ruleName,
      typology: row.ruleTypology,
      severity: row.ruleSeverity,
    },
    customer: {
      id: row.customerId,
      name: row.customerName,
      country: row.customerCountry,
      type: row.customerType,
      riskRating: row.customerRiskRating,
    },
  };
}

// The database guarantees the closure columns are filled together.
function toClosure(row: AlertRow): AlertDetail["closure"] {
  if (!row.closedReason || !row.closedNote || !row.closedByName || !row.closedAt) return null;
  return {
    reason: row.closedReason,
    note: row.closedNote,
    closedByName: row.closedByName,
    closedAt: row.closedAt.toISOString(),
  };
}

export async function getAlertPage(
  ctx: AppContext,
  query: AlertListQuery,
  userId: number,
): Promise<Paginated<AlertSummary>> {
  const { rows, total } = await listAlerts(ctx.db, query, userId);
  return toPage(rows.map(toSummary), total, query);
}

export async function getAlertDetail(ctx: AppContext, id: number): Promise<AlertDetail> {
  const row = await findAlert(ctx.db, id);
  if (!row) throw HttpError.notFound("Alert not found.");
  const [transactions, inCase, sarId, openCase] = await Promise.all([
    listAlertTransactions(ctx.db, id),
    findCaseForAlert(ctx.db, id),
    findSarIdForAlert(ctx.db, id),
    findOpenCase(ctx.db, row.customerId),
  ]);
  return {
    ...toSummary(row),
    ruleVersion: row.ruleVersion,
    evidence: evidenceSchema.parse(row.evidence),
    transactions: transactions.map(toTransaction),
    caseId: inCase?.caseId ?? null,
    caseOriginAlertId: inCase?.originAlertId ?? null,
    sarId,
    customerCase: openCase
      ? {
          id: openCase.id,
          originAlertId: openCase.originAlertId,
          assigneeId: openCase.assigneeId,
          acceptsAlerts: WORKABLE_STATUSES.includes(openCase.status),
        }
      : null,
    closure: toClosure(row),
  };
}
