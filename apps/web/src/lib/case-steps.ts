import type { CaseDetail, Investigation } from "@casetrace/shared";
import { DECISION_LABELS, OUTCOME_LABELS } from "@/components/features/investigation/labels";
import { formatDate } from "./format";

export type CaseStepKey = "start" | "scope" | "red_flags" | "rfi" | "analysis" | "decision" | "qa";

export type CaseStepState = "done" | "current" | "upcoming" | "optional";

export interface CaseStep {
  key: CaseStepKey;
  name: string;
  // What the step asks of the analyst, said once.
  ask: string;
  state: CaseStepState;
  // What was decided, once the step is done.
  summary?: string | undefined;
}

const STEPS: { key: CaseStepKey; name: string; ask: string }[] = [
  { key: "start", name: "Start", ask: "Take the case on and start the investigation." },
  {
    key: "scope",
    name: "Scope",
    ask: "Say in your own words what was reported, and choose the period to review.",
  },
  {
    key: "red_flags",
    name: "Red flags",
    ask: "Keep the red flags that apply: add them from the catalogue, remove any that do not with the trash icon.",
  },
  {
    key: "rfi",
    name: "Request further information",
    ask: "Only if something needs explaining: send a request for information.",
  },
  { key: "analysis", name: "Analysis", ask: "Explain what is happening on the account." },
  {
    key: "decision",
    name: "Decision",
    ask: "Close after review, or escalate, and say why.",
  },
  { key: "qa", name: "Send to QA", ask: "A second analyst reviews the case before it closes." },
];

const decided = (item: Investigation) =>
  item.redFlags.filter((flag) => flag.decision !== null && flag.decision !== undefined);

// Each step's state and summary, from the case and its saved investigation; the first open
// required step is current, and the optional RFI step never blocks the way.
export function caseSteps(item: CaseDetail, investigation: Investigation | undefined): CaseStep[] {
  const started = item.status !== "open";
  const atQa = ["pending_qa", "closed_reviewed", "closed_escalated"].includes(item.status);
  const inv = investigation;
  const flags = inv ? decided(inv) : [];
  const analysed = Boolean(inv?.analysis.trim());
  const concluded = Boolean(inv?.outcome && inv.rationale.trim());
  // A case sent to QA has finished every required step, whatever the saved investigation shows.
  const done: Record<CaseStepKey, boolean> = {
    start: started || atQa,
    scope: Boolean(inv?.sarSummary && inv.periodFrom) || atQa,
    // A case may have no red flags at all: moving on to the analysis settles the step.
    red_flags: flags.length > 0 || analysed || concluded || atQa,
    rfi: item.rfis.length > 0,
    analysis: analysed || atQa,
    decision: concluded || atQa,
    qa: atQa,
  };
  const summaries: Partial<Record<CaseStepKey, string>> = {
    start: started ? `Opened ${formatDate(item.openedAt)}` : undefined,
    scope:
      inv?.periodFrom && inv.periodTo
        ? `${formatDate(inv.periodFrom)} to ${formatDate(inv.periodTo)}`
        : undefined,
    red_flags: flags.length
      ? `${flags.filter((f) => f.decision === "confirmed").length} ${DECISION_LABELS.confirmed.toLowerCase()}, ${flags.filter((f) => f.decision === "dismissed").length} ${DECISION_LABELS.dismissed.toLowerCase()}`
      : "None kept",
    rfi: item.rfis.length ? `${item.rfis.length} sent` : "Not needed so far",
    analysis: analysed && inv ? `${inv.analysis.trim().slice(0, 80)}…` : undefined,
    decision: inv?.outcome ? OUTCOME_LABELS[inv.outcome] : undefined,
    qa: atQa ? "With QA" : undefined,
  };
  let currentFound = false;
  return STEPS.map((step) => {
    let state: CaseStepState;
    if (done[step.key]) state = "done";
    else if (step.key === "rfi") state = "optional";
    else if (!currentFound) {
      state = "current";
      currentFound = true;
    } else state = "upcoming";
    // A finished step says what was decided; the optional RFI step says so even when skipped.
    const summary = done[step.key] || step.key === "rfi" ? summaries[step.key] : undefined;
    return { ...step, state, summary };
  });
}
