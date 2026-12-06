import type { UserRole } from "@casetrace/shared";

export const ROLE_LABELS: Record<UserRole, string> = {
  analyst: "Analyst",
  qa: "QA reviewer",
  admin: "Admin",
};

// What each role can do in the current version, shown on the login page.
export const ROLE_SUMMARIES: Record<UserRole, string> = {
  analyst: "Triages alerts, writes SARs, investigates cases and submits them to QA.",
  qa: "Reviews submitted cases, approves or returns them, and reads the evidence.",
  admin: "Tunes and backtests rules, records referrals, assigns SARs, reads alerts and cases.",
};

export const canTriage = (role: UserRole) => role === "analyst";
