import type { SubmissionSnapshot, SubmitCaseRequest } from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { listAlertsInCase } from "../alerts/alert-repository.js";
import { toSummary as toAlertSummary } from "../alerts/alert-service.js";
import { changeCase, moveCase } from "../cases/case-change.js";
import { assertCurrentInvestigation } from "../investigations/investigation-edit-service.js";
import { loadInvestigation } from "../investigations/investigation-service.js";
import { listCaseRfis } from "../rfis/rfi-repository.js";
import { listCaseSarSummaries } from "../sars/sar-repository.js";
import { findLatestSubmission, insertSubmission } from "./review-repository.js";

// What QA will read: the investigation and the facts it rests on, as they are now.
async function takeSnapshot(tx: DbOrTx, caseId: number): Promise<SubmissionSnapshot> {
  const draft = await loadInvestigation(tx, caseId);
  const { periodFrom, periodTo, scope, outcome } = draft;
  if (draft.missing.length || !periodFrom || !periodTo || !scope || !outcome) {
    throw new HttpError(409, "investigation_incomplete", draft.missing.join(" "));
  }
  const alerts = (await listAlertsInCase(tx, caseId)).map(toAlertSummary);
  const rfis = await listCaseRfis(tx, caseId);
  return {
    sarSummary: draft.sarSummary,
    periodFrom,
    periodTo,
    scope,
    redFlags: draft.redFlags.filter((flag) => flag.decision),
    analysis: draft.analysis,
    outcome,
    rationale: draft.rationale,
    sars: await listCaseSarSummaries(tx, caseId),
    alerts: alerts.map((a) => ({
      id: a.id,
      ruleName: a.rule.name,
      score: a.score,
      summary: a.summary,
    })),
    rfis: rfis.map((r) => ({ id: r.id, outcome: r.outcome, comment: r.decisionComment })),
  };
}

// Hands the finished investigation to QA and stores it as a new version.
export function submitToQa(
  ctx: AppContext,
  caseId: number,
  userId: number,
  { version }: SubmitCaseRequest,
) {
  return changeCase(ctx, { caseId, userId, allowed: ["in_progress"] }, async (tx, current) => {
    await assertCurrentInvestigation(tx, caseId, version);
    const snapshot = await takeSnapshot(tx, caseId);
    const previous = await findLatestSubmission(tx, caseId);
    const number = (previous?.version ?? 0) + 1;
    const submissionId = await insertSubmission(tx, {
      caseId,
      version: number,
      submittedById: userId,
      outcome: snapshot.outcome,
      snapshot,
    });
    await moveCase(tx, current, "pending_qa", {
      actorId: userId,
      action: "case.submitted_to_qa",
      details: { submissionId, version: number, outcome: snapshot.outcome },
    });
  });
}
