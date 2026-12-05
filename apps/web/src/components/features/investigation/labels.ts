import type { InvestigationOutcome, RedFlagCode, RedFlagDecision } from "@casetrace/shared";

export const RED_FLAG_LABELS: Record<RedFlagCode, string> = {
  cash_below_threshold: "Repeated cash deposits just below the reporting threshold",
  deposits_by_several_people: "Deposits made by several people or at several places",
  rapid_pass_through: "Incoming funds leave again shortly after arriving",
  dormant_account_surge: "A new or dormant account suddenly handles large amounts",
  many_unrelated_senders: "Many unrelated senders pay one account",
  references_do_not_fit: "Payment references or amounts do not fit the account's purpose",
  listed_jurisdiction: "Payments to or from a FATF-listed jurisdiction",
  unexplained_routing: "Payments routed through third countries without a business reason",
  above_declared_activity: "Turnover far above the declared activity",
  no_economic_purpose: "Large or complex payments without an apparent purpose",
  sudden_change: "Sudden change in volume, frequency or counterparties",
  shell_company_pattern: "Large flows abroad without ordinary business payments",
  no_real_operations: "No sign of staff, premises or ongoing activity",
  p2p_to_crypto: "Small private inflows with crypto references, moved to an exchange",
  unhosted_wallets: "Transfers through unhosted wallets",
};

export const DECISION_LABELS: Record<RedFlagDecision, string> = {
  confirmed: "Confirmed",
  dismissed: "Dismissed",
};

export const OUTCOME_LABELS: Record<InvestigationOutcome, string> = {
  close_after_review: "Close after review",
  escalate: "Escalate",
};

export const OUTCOME_HINTS: Record<InvestigationOutcome, string> = {
  close_after_review: "No further action once QA agrees.",
  escalate: "Needs at least one confirmed red flag. Simulated: nothing is filed anywhere.",
};
