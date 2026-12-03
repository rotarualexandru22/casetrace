import type { CaseDetail, RfiStage } from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { changeCase } from "../cases/case-change.js";
import type { LockedCase } from "../cases/case-repository.js";
import { rfiStage } from "./rfi-policy.js";
import { findRfi, updateRfi, type RfiRow } from "./rfi-repository.js";

export interface RfiTarget {
  caseId: number;
  rfiId: number;
  userId: number;
}

export interface RfiContext {
  tx: DbOrTx;
  rfi: RfiRow;
  stage: RfiStage;
  current: LockedCase;
  now: Date;
}

// Runs one change on the open RFI of a case the user owns; the case lock also guards its RFI.
export function changeRfi(
  ctx: AppContext,
  target: RfiTarget,
  change: (context: RfiContext) => Promise<void>,
): Promise<CaseDetail> {
  const { caseId, userId } = target;
  return changeCase(ctx, { caseId, userId, allowed: ["pending_rfi"] }, async (tx, current) => {
    const rfi = await findRfi(tx, caseId, target.rfiId);
    if (!rfi) throw HttpError.notFound("RFI not found.");
    const now = new Date();
    const stage = rfiStage(rfi, now);
    if (stage === "closed") throw new HttpError(409, "rfi_closed", "This RFI is already closed.");
    await change({ tx, rfi, stage, current, now });
  });
}

// Writes an RFI change together with its audit entry on the case.
export async function saveRfi(
  { tx, rfi }: RfiContext,
  actorId: number,
  action: string,
  changes: Parameters<typeof updateRfi>[2],
): Promise<void> {
  await updateRfi(tx, rfi.id, changes);
  const previous = new Map<string, unknown>(Object.entries(rfi));
  const before = Object.fromEntries(
    Object.keys(changes).map((key) => [key, previous.get(key) ?? null]),
  );
  await recordAudit(tx, {
    actorId,
    action,
    entityType: "case",
    entityId: rfi.caseId,
    before: { rfiId: rfi.id, ...before },
    after: { rfiId: rfi.id, ...changes },
  });
}
