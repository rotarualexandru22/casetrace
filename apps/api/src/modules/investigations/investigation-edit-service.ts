import type {
  DecideRedFlagRequest,
  RedFlagCode,
  SaveAnalysisRequest,
  SaveDecisionRequest,
  SaveScopeRequest,
} from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { withOwnedCase, type CaseTarget } from "../cases/case-change.js";
import {
  deleteFlag,
  deleteSuggestedFlags,
  findInvestigation,
  listDecidedFlags,
  upsertFlag,
  upsertInvestigation,
} from "./investigation-repository.js";
import { getInvestigation, reviewWindow } from "./investigation-service.js";
import { suggestRedFlags } from "./red-flag-checks.js";

type Values<T> = Omit<T, "version">;

type Step = { version: string | null } & (
  | { step: "scope"; values: Values<SaveScopeRequest> }
  | { step: "analysis"; values: Values<SaveAnalysisRequest> }
  | { step: "decision"; values: Values<SaveDecisionRequest> }
);

type Owner = Pick<CaseTarget, "caseId" | "userId">;

// Investigating continues while an RFI is awaited.
const investigating = (owner: Owner): CaseTarget => ({
  ...owner,
  allowed: ["in_progress", "pending_rfi"],
});

// Rejects a change made on an older copy of the investigation.
export async function assertCurrentInvestigation(
  tx: DbOrTx,
  caseId: number,
  version: string | null,
) {
  const saved = await findInvestigation(tx, caseId);
  const current = saved ? saved.updatedAt.getTime() : null;
  if (current !== (version === null ? null : Date.parse(version))) {
    throw new HttpError(
      409,
      "stale_investigation",
      "The investigation changed elsewhere. Check the latest version and try again.",
    );
  }
}

// Decisions on suggested flags belong to the period they were made on.
async function clearOutdatedFlags(tx: DbOrTx, caseId: number, change: Step) {
  if (change.step !== "scope") return [];
  const saved = await findInvestigation(tx, caseId);
  const { periodFrom, periodTo } = change.values;
  if (saved?.periodFrom === periodFrom && saved.periodTo === periodTo) return [];
  return deleteSuggestedFlags(tx, caseId);
}

// Saves one written step of the investigation.
export async function saveStep(ctx: AppContext, owner: Owner, change: Step) {
  await withOwnedCase(ctx, investigating(owner), async (tx) => {
    await assertCurrentInvestigation(tx, owner.caseId, change.version);
    const clearedFlags = await clearOutdatedFlags(tx, owner.caseId, change);
    await upsertInvestigation(tx, owner.caseId, change.values);
    await recordAudit(tx, {
      actorId: owner.userId,
      action: `case.${change.step}_saved`,
      entityType: "case",
      entityId: owner.caseId,
      after: clearedFlags.length ? { ...change.values, clearedFlags } : change.values,
    });
  });
  return getInvestigation(ctx, owner.caseId);
}

// What the check behind this flag finds in the saved period, if anything.
async function findingFor(tx: DbOrTx, caseId: number, customerId: number, code: RedFlagCode) {
  const saved = await findInvestigation(tx, caseId);
  if (!saved?.periodFrom || !saved.periodTo) return undefined;
  const window = { ...reviewWindow(saved.periodFrom, saved.periodTo), customerIds: [customerId] };
  return (await suggestRedFlags(tx, window, code)).get(code);
}

// Confirms, dismisses or reopens a red flag; whether it was suggested is decided by its check.
export async function decideRedFlag(
  ctx: AppContext,
  owner: Owner,
  code: RedFlagCode,
  { decision }: DecideRedFlagRequest,
) {
  await withOwnedCase(ctx, investigating(owner), async (tx, current) => {
    const previous = (await listDecidedFlags(tx, owner.caseId)).find((f) => f.code === code);
    if (decision === null) {
      await deleteFlag(tx, owner.caseId, code);
    } else {
      const finding = await findingFor(tx, owner.caseId, current.customerId, code);
      await upsertFlag(tx, {
        caseId: owner.caseId,
        code,
        decision,
        origin: finding === undefined ? (previous?.origin ?? "manual") : "suggested",
        evidence: finding ?? previous?.evidence ?? null,
        decidedById: owner.userId,
      });
    }
    await upsertInvestigation(tx, owner.caseId, {});
    await recordAudit(tx, {
      actorId: owner.userId,
      action: "case.red_flag_decided",
      entityType: "case",
      entityId: owner.caseId,
      before: { code, decision: previous?.decision ?? null },
      after: { code, decision },
    });
  });
  return getInvestigation(ctx, owner.caseId);
}
