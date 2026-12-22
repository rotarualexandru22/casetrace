import {
  completeSarSectionsSchema,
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

// The guided SAR form: which sections each step asks for; the last step reads the SAR back.
export const SAR_STEPS = [
  { name: "Customer", sections: ["who", "locations"] },
  { name: "What happened", sections: ["summary", "activity", "timing", "method"] },
  { name: "Why and evidence", sections: ["reason"] },
  { name: "Review and file", sections: [] },
] as const satisfies readonly { name: string; sections: readonly SarSection[] }[];

export type SarStepName = (typeof SAR_STEPS)[number]["name"];

// The step that asks for a section.
export function stepOfSection(section: SarSection): SarStepName {
  return SAR_STEPS.find((step) => (step.sections as readonly SarSection[]).includes(section))!.name;
}

// What is wrong with the sections a step asks for, by the same rules the API applies at filing.
export function stepErrors(
  name: SarStepName,
  sections: Record<SarSection, string>,
): Partial<Record<SarSection, string>> {
  const asked = SAR_STEPS.find((item) => item.name === name)!.sections as readonly SarSection[];
  const parsed = completeSarSectionsSchema.safeParse(sections);
  const errors: Partial<Record<SarSection, string>> = {};
  for (const issue of parsed.success ? [] : parsed.error.issues) {
    const section = asked.find((value) => value === issue.path[0]);
    if (section) errors[section] ??= issue.message;
  }
  return errors;
}

// A step is done once the sections it asks for would pass the filing check.
export function isStepDone(name: SarStepName, sections: Record<SarSection, string>): boolean {
  const asked = SAR_STEPS.find((item) => item.name === name)!.sections;
  return asked.length > 0 && Object.keys(stepErrors(name, sections)).length === 0;
}

// One line on what each section is for, shown under its label.
export const SECTION_HINTS: Record<SarSection, string> = {
  who: "The customer and anyone acting with them: names, roles, accounts.",
  locations: "Countries, branches and channels involved.",
  summary: "Two or three sentences a reviewer can read first.",
  activity: "The transactions or behaviour that caught attention.",
  timing: "The period and any pattern in the dates.",
  method: "How the funds moved: channels, instruments, intermediaries.",
  reason: "Why this does not fit the customer, in your own words.",
};
