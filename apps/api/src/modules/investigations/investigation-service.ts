import {
  RED_FLAGS,
  type CaseStatus,
  type Investigation,
  type RedFlagState,
} from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { DAY_MS } from "../cases/case-policy.js";
import { findCase } from "../cases/case-repository.js";
import { listWaitingSarIds } from "../sars/sar-repository.js";
import { findInvestigation, listDecidedFlags } from "./investigation-repository.js";
import { suggestRedFlags } from "./red-flag-checks.js";
import { selectScopeFigures } from "./scope-repository.js";

// The review period as instants: both dates are included in full, in UTC.
export function reviewWindow(from: string, to: string) {
  return { from: new Date(`${from}T00:00:00Z`), to: new Date(Date.parse(to) + DAY_MS) };
}

// What still stands between an investigation and its submission to QA.
export function missingSteps(
  draft: Pick<
    Investigation,
    | "sarSummary"
    | "periodFrom"
    | "analysis"
    | "outcome"
    | "rationale"
    | "redFlags"
    | "waitingSarIds"
  >,
  status: CaseStatus,
): string[] {
  const escalating = draft.outcome === "escalate";
  const confirmed = draft.redFlags.some((flag) => flag.decision === "confirmed");
  return [
    !draft.sarSummary || !draft.periodFrom ? "Summarise the SAR and choose the review period." : "",
    !draft.analysis ? "Write the analysis." : "",
    !draft.outcome || !draft.rationale ? "Choose an outcome and explain it." : "",
    escalating && !confirmed ? "Confirm at least one red flag to escalate." : "",
    status === "pending_rfi" ? "Decide the open RFI." : "",
    status === "open" ? "Start the investigation." : "",
    draft.waitingSarIds.length ? "Add every waiting SAR of this customer to the case." : "",
  ].filter(Boolean);
}

// The saved investigation with the figures and suggestions computed for its review period.
export async function loadInvestigation(db: DbOrTx, caseId: number): Promise<Investigation> {
  const current = await findCase(db, caseId);
  if (!current) throw HttpError.notFound("Case not found.");
  const saved = await findInvestigation(db, caseId);
  const decided = await listDecidedFlags(db, caseId);
  const period =
    saved?.periodFrom && saved.periodTo ? reviewWindow(saved.periodFrom, saved.periodTo) : null;
  const scope = period ? await selectScopeFigures(db, current.customerId, period) : null;
  const suggested = period
    ? await suggestRedFlags(db, { ...period, customerIds: [current.customerId] })
    : new Map<never, string>();

  // Catalogue order, keeping every flag that is suggested now or was decided before.
  const redFlags = RED_FLAGS.flatMap(({ code }): RedFlagState[] => {
    const choice = decided.find((flag) => flag.code === code);
    const finding = suggested.get(code);
    if (!choice && finding === undefined) return [];
    return [
      {
        code,
        origin: finding === undefined ? choice!.origin : "suggested",
        evidence: finding ?? choice?.evidence ?? null,
        // A suggested flag counts as confirmed until the analyst removes (dismisses) it.
        decision: choice?.decision ?? (finding === undefined ? null : "confirmed"),
      },
    ];
  });

  const draft = {
    version: saved?.updatedAt.toISOString() ?? null,
    sarSummary: saved?.sarSummary ?? "",
    periodFrom: saved?.periodFrom ?? null,
    periodTo: saved?.periodTo ?? null,
    analysis: saved?.analysis ?? "",
    outcome: saved?.outcome ?? null,
    rationale: saved?.rationale ?? "",
    scope,
    redFlags,
    waitingSarIds: await listWaitingSarIds(db, current.customerId),
  };
  return { ...draft, missing: missingSteps(draft, current.status) };
}

export function getInvestigation(ctx: AppContext, caseId: number) {
  return loadInvestigation(ctx.db, caseId);
}
