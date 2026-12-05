import type { AuditEntry, AuditQuery, Paginated } from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { toPage } from "../../utils/pagination.js";
import { findCase } from "../cases/case-repository.js";
import { listCaseAudit } from "./audit-repository.js";

// Everything recorded about a case, its SARs and its alerts, newest first.
export async function getCaseAudit(
  ctx: AppContext,
  caseId: number,
  query: AuditQuery,
): Promise<Paginated<AuditEntry>> {
  if (!(await findCase(ctx.db, caseId))) throw HttpError.notFound("Case not found.");
  const { rows, total } = await listCaseAudit(ctx.db, caseId, query);
  return toPage(rows, total, query);
}
