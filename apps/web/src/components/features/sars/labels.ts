import {
  SAR_REQUIRED_SECTIONS,
  type SarSection,
  type SarSource,
  type SarStatus,
} from "@casetrace/shared";

export const SAR_SOURCE_LABELS: Record<SarSource, string> = {
  analyst: "Analyst",
  branch_staff: "Branch staff",
  customer_service: "Customer service",
  other_team: "Other team",
};

export const SAR_STATUS_LABELS: Record<SarStatus, string> = {
  draft: "Draft",
  queued: "In the queue",
  assigned: "Assigned",
  opened: "Case opened",
  discarded: "Discarded",
};

export const SECTION_LABELS: Record<SarSection, string> = {
  summary: "Summary",
  who: "Who",
  locations: "Where",
  reason: "Why suspicious",
  activity: "What",
  timing: "When",
  method: "How",
};

// The order the sections are read in; the required ones are marked in the form.
export const SECTION_ORDER: readonly SarSection[] = [
  "summary",
  "who",
  "activity",
  "timing",
  "locations",
  "method",
  "reason",
];

export const isRequired = (section: SarSection) =>
  (SAR_REQUIRED_SECTIONS as readonly string[]).includes(section);

export const sarReference = (id: number) => `SAR-${String(id).padStart(4, "0")}`;
