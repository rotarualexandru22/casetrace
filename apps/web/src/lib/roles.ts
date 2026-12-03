import type { UserRole } from "@casetrace/shared";

export const ROLE_LABELS: Record<UserRole, string> = {
  analyst: "Analyst",
  qa: "QA reviewer",
  admin: "Admin",
};

// What each role can do in the current version, shown on the login page.
export const ROLE_SUMMARIES: Record<UserRole, string> = {
  analyst: "Triages alerts, opens cases, requests information and submits cases to QA.",
  qa: "Reads alerts, cases and the evidence behind them.",
  admin: "Reads alerts, cases and the evidence behind them.",
};

export const canTriage = (role: UserRole) => role === "analyst";
