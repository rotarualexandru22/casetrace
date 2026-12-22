import type { AlertCloseReason, AlertStatus, Transaction, Typology } from "@casetrace/shared";

export const STATUS_LABELS: Record<AlertStatus, string> = {
  open: "Unreviewed",
  in_review: "In review",
  closed_false_positive: "Cleared: false positive",
  escalated: "Escalated",
};

export const TYPOLOGY_LABELS: Record<Typology, string> = {
  structuring: "Structuring",
  pass_through: "Pass-through",
  funnel: "Funnel account",
  high_risk_jurisdiction: "High-risk jurisdiction",
  profile_deviation: "Profile deviation",
  shell_company: "Shell company",
  p2p_crypto: "P2P crypto",
};

export const CLOSE_REASON_LABELS: Record<AlertCloseReason, string> = {
  explained_by_profile: "Explained by customer profile",
  documented_activity: "Documented legitimate activity",
  duplicate: "Duplicate alert",
  data_error: "Data error",
  other: "Other",
};

export const CHANNEL_LABELS: Record<Transaction["channel"], string> = {
  transfer: "Transfer",
  card: "Card",
  cash: "Cash",
  crypto: "Crypto",
  p2p: "P2P",
};

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const regions = new Intl.DisplayNames(["en"], { type: "region" });

export const countryName = (code: string) => regions.of(code) ?? code;

// Splits a finding into plain text and euro amounts, so the amounts can carry the emphasis.
export function splitAmounts(text: string): { text: string; amount: boolean }[] {
  return text
    .split(/(€[\d,]+(?:\.\d+)?)/)
    .filter(Boolean)
    .map((part) => ({ text: part, amount: part.startsWith("€") }));
}
