import type { UserRole } from "@casetrace/shared";

export const ROLE_LABELS: Record<UserRole, string> = {
  analyst: "Analyst",
  qa: "QA reviewer",
  admin: "Admin",
};

// What each role can do in the current version, shown on the login page.
export const ROLE_SUMMARIES: Record<UserRole, string> = {
  analyst: "Triages alerts: reads the evidence, takes ownership and clears false positives.",
  qa: "Reads the queue and the evidence behind each alert.",
  admin: "Reads the queue and the evidence behind each alert.",
};

export const canTriage = (role: UserRole) => role === "analyst";
