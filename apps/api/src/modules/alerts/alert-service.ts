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
import { toTransaction } from "../transactions/transaction-service.js";
import { findAlert, listAlerts, listAlertTransactions, type AlertRow } from "./alert-repository.js";

const evidenceSchema = alertDetailSchema.shape.evidence;

function toSummary(row: AlertRow): AlertSummary {
  return {
    id: row.id,
    score: row.score,
    status: row.status,
    assigneeId: row.assigneeId,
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

export async function getAlertPage(
  ctx: AppContext,
  query: AlertListQuery,
): Promise<Paginated<AlertSummary>> {
  const { rows, total } = await listAlerts(ctx.db, query);
  return toPage(rows.map(toSummary), total, query);
}

export async function getAlertDetail(ctx: AppContext, id: number): Promise<AlertDetail> {
  const row = await findAlert(ctx.db, id);
  if (!row) throw HttpError.notFound("Alert not found.");
  const transactions = await listAlertTransactions(ctx.db, id);
  return {
    ...toSummary(row),
    ruleVersion: row.ruleVersion,
    evidence: evidenceSchema.parse(row.evidence),
    transactions: transactions.map(toTransaction),
  };
}
