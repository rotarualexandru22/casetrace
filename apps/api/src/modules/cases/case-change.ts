import type { CaseDetail, CaseStatus } from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { lockCase, updateCase, type LockedCase } from "./case-repository.js";
import { getCaseDetail } from "./case-service.js";
import { assertTransition } from "./case-workflow.js";

export interface CaseTarget {
  caseId: number;
  userId: number;
  allowed: readonly CaseStatus[];
}

// Runs one change on a locked case for its owner, then returns the case as it now stands.
export async function changeCase(
  ctx: AppContext,
  target: CaseTarget,
  change: (tx: DbOrTx, current: LockedCase) => Promise<void>,
): Promise<CaseDetail> {
  await ctx.db.transaction(async (tx) => {
    const current = await lockCase(tx, target.caseId);
    if (!current) throw HttpError.notFound("Case not found.");
    if (current.assigneeId !== target.userId) {
      throw new HttpError(409, "not_case_owner", "Only the analyst who owns the case can do this.");
    }
    if (!target.allowed.includes(current.status)) {
      const status = current.status.replaceAll("_", " ");
      throw new HttpError(
        409,
        "invalid_case_status",
        `This is not possible while the case is ${status}.`,
      );
    }
    await change(tx, current);
  });
  return getCaseDetail(ctx, target.caseId);
}

// Moves a locked case through the state machine and audits the move.
export async function moveCase(
  tx: DbOrTx,
  current: LockedCase,
  to: CaseStatus,
  entry: { actorId: number; action: string },
): Promise<void> {
  assertTransition(current.status, to);
  await updateCase(tx, current.id, { status: to });
  await recordAudit(tx, {
    ...entry,
    entityType: "case",
    entityId: current.id,
    before: { status: current.status },
    after: { status: to },
  });
}
