import type { Paginated, SarDetail, SarListQuery, SarSummary } from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { toPage } from "../../utils/pagination.js";
import { listAlertsInSar } from "../alerts/alert-repository.js";
import { toSummary as toAlertSummary } from "../alerts/alert-service.js";
import { findOpenCase } from "../cases/case-repository.js";
import { WORKABLE_STATUSES } from "../cases/case-workflow.js";
import { findSar, listSars, listSarsInCase, type SarRow } from "./sar-repository.js";

function toSarSummary(row: SarRow): SarSummary {
  return {
    id: row.id,
    status: row.status,
    source: row.source,
    priority: row.priority,
    summary: row.summary,
    customer: {
      id: row.customerId,
      name: row.customerName,
      country: row.customerCountry,
      type: row.customerType,
      riskRating: row.customerRiskRating,
    },
    authorId: row.authorId,
    authorName: row.authorName,
    assigneeId: row.assigneeId,
    assigneeName: row.assigneeName,
    caseId: row.caseId,
    caseOriginAlertId: row.caseOriginAlertId,
    alertCount: row.alertCount,
    createdAt: row.createdAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
  };
}

async function toSarDetail(ctx: AppContext, row: SarRow): Promise<SarDetail> {
  const [alerts, openCase] = await Promise.all([
    listAlertsInSar(ctx.db, row.id),
    findOpenCase(ctx.db, row.customerId),
  ]);
  const { summary, who, locations, reason, activity, timing, method } = row;
  return {
    ...toSarSummary(row),
    version: row.updatedAt.toISOString(),
    sections: { summary, who, locations, reason, activity, timing, method },
    alerts: alerts.map(toAlertSummary),
    customerCase: openCase
      ? {
          id: openCase.id,
          originAlertId: openCase.originAlertId,
          assigneeId: openCase.assigneeId,
          acceptsSars: WORKABLE_STATUSES.includes(openCase.status),
        }
      : null,
  };
}

export async function getSarPage(
  ctx: AppContext,
  query: SarListQuery,
  userId: number,
): Promise<Paginated<SarSummary>> {
  const { rows, total } = await listSars(ctx.db, query, userId);
  return toPage(rows.map(toSarSummary), total, query);
}

// Discarded SARs are gone, and a draft exists only for the person writing it.
export async function requireVisibleSar(ctx: AppContext, id: number, userId: number) {
  const row = await findSar(ctx.db, id);
  const hidden =
    !row || row.status === "discarded" || (row.status === "draft" && row.authorId !== userId);
  if (hidden) throw HttpError.notFound("SAR not found.");
  return row;
}

export async function getSarDetail(ctx: AppContext, id: number, userId: number) {
  return toSarDetail(ctx, await requireVisibleSar(ctx, id, userId));
}

// The SARs a case investigates, oldest first.
export async function getCaseSars(ctx: AppContext, caseId: number) {
  const rows = await listSarsInCase(ctx.db, caseId);
  return { data: await Promise.all(rows.map((row) => toSarDetail(ctx, row))) };
}
