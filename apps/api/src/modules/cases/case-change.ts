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

type CaseChange = (tx: DbOrTx, current: LockedCase) => Promise<void>;

// Runs one change on a locked case for its owner, in an allowed status.
export async function withOwnedCase(
  ctx: AppContext,
  target: CaseTarget,
  change: CaseChange,
): Promise<void> {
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
}

// The same, returning the case as it now stands.
export async function changeCase(
  ctx: AppContext,
  target: CaseTarget,
  change: CaseChange,
): Promise<CaseDetail> {
  await withOwnedCase(ctx, target, change);
  return getCaseDetail(ctx, target.caseId);
}

// Moves a locked case through the state machine and audits the move.
export async function moveCase(
  tx: DbOrTx,
  current: LockedCase,
  to: CaseStatus,
  { details, ...entry }: { actorId: number; action: string; details?: Record<string, unknown> },
): Promise<void> {
  assertTransition(current.status, to);
  await updateCase(tx, current.id, { status: to });
  await recordAudit(tx, {
    ...entry,
    entityType: "case",
    entityId: current.id,
    before: { status: current.status },
    after: { ...details, status: to },
  });
}
