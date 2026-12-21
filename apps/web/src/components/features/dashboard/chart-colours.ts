import type { AlertStatus, CasePriority } from "@casetrace/shared";

// Chart inks are the system's own tokens, so light and dark follow the theme with no extra wiring.
export const INK = {
  data: "var(--blue)",
  grid: "var(--rule-hair)",
  axis: "var(--ink-secondary)",
  surface: "var(--paper)",
  band: "var(--band)",
} as const;

// Alert states wear the same inks as their review marks.
export const STATUS_INK: Record<AlertStatus, string> = {
  open: "var(--rule-control)",
  in_review: "var(--blue)",
  closed_false_positive: "var(--green)",
  escalated: "var(--red)",
};

// Priorities follow their badges: scarlet high, ochre medium, slate low.
export const PRIORITY_INK: Record<CasePriority, string> = {
  high: "var(--red)",
  medium: "var(--ochre)",
  low: "var(--rule-control)",
};
