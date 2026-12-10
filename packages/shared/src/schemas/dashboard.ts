import { z } from "zod";
import { alertCloseReasonSchema, typologySchema } from "./alerts.js";
import { casePrioritySchema } from "./cases.js";
import { isoDateTimeSchema } from "./common.js";
import { qaReturnReasonSchema } from "./investigations.js";

// Age bands for open cases, in whole days since opening.
export const CASE_AGE_BANDS = ["0_5", "6_10", "11_20", "21_30", "over_30"] as const;

export const caseAgeBandSchema = z.enum(CASE_AGE_BANDS);
export type CaseAgeBand = z.infer<typeof caseAgeBandSchema>;

const count = z.number().int().min(0);

export const ruleAlertFiguresSchema = z.object({
  code: z.string(),
  name: z.string(),
  typology: typologySchema,
  total: count,
  open: count,
  inReview: count,
  clearedFalsePositive: count,
  escalated: count,
  // Cleared as false positive among decided (cleared or escalated) alerts; null when none decided.
  falsePositiveShare: z.number().min(0).max(1).nullable(),
});

export const caseAgeRowSchema = z.object({
  band: caseAgeBandSchema,
  high: count,
  medium: count,
  low: count,
  total: count,
});

export const slaRowSchema = z.object({
  priority: casePrioritySchema,
  open: count,
  openPastDue: count,
  closed: count,
  // Closed by an approving QA review after the due date.
  closedLate: count,
});

export const dashboardSchema = z.object({
  asOf: isoDateTimeSchema,
  alertsByRule: z.array(ruleAlertFiguresSchema),
  caseAgeing: z.array(caseAgeRowSchema),
  sla: z.array(slaRowSchema),
  dispositions: z.object({
    alertCloseReasons: z.array(z.object({ reason: alertCloseReasonSchema, count })),
    caseOutcomes: z.object({ closedReviewed: count, closedEscalated: count }),
    qaReviews: z.object({ approved: count, returned: count }),
    qaReturnReasons: z.array(z.object({ reason: qaReturnReasonSchema, count })),
  }),
});

export type RuleAlertFigures = z.infer<typeof ruleAlertFiguresSchema>;
export type CaseAgeRow = z.infer<typeof caseAgeRowSchema>;
export type SlaRow = z.infer<typeof slaRowSchema>;
export type Dashboard = z.infer<typeof dashboardSchema>;
