import type { QaCheck, QaResult, QaReturnReason } from "@casetrace/shared";

export const QA_CHECK_LABELS: Record<QaCheck, string> = {
  concerns_addressed: "Every concern in the SAR and alerts is addressed",
  facts_match: "Amounts, dates and parties match the records",
  profile_assessed: "Activity is assessed against the customer profile",
  rfi_assessed: "RFI is assessed, or its absence is justified",
  outcome_supported: "The outcome follows from the evidence",
  text_clear: "The text is clear on its own",
};

export const RETURN_REASON_LABELS: Record<QaReturnReason, string> = {
  facts_wrong_or_missing: "Facts wrong or missing",
  analysis_insufficient: "Analysis insufficient",
  rfi_needed: "RFI needed or not assessed",
  outcome_not_supported: "Outcome not supported",
  narrative_unclear: "Narrative unclear",
};

export const QA_RESULT_LABELS: Record<QaResult, string> = {
  approved: "Approved",
  returned: "Returned",
};
