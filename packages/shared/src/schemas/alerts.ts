import { z } from "zod";
import { isoDateTimeSchema, paginationQuerySchema } from "./common.js";
import { customerTypeSchema, riskRatingSchema } from "./customers.js";
import { transactionSchema } from "./transactions.js";

export const TYPOLOGIES = [
  "structuring",
  "pass_through",
  "funnel",
  "high_risk_jurisdiction",
  "profile_deviation",
  "shell_company",
  "p2p_crypto",
] as const;
export const RULE_SEVERITIES = ["low", "medium", "high"] as const;
export const RULE_RUN_STATUSES = ["running", "completed", "failed"] as const;
export const ALERT_STATUSES = ["open", "in_review", "closed_false_positive", "escalated"] as const;

export const ALERT_CLOSE_REASONS = [
  "explained_by_profile",
  "documented_activity",
  "duplicate",
  "data_error",
  "other",
] as const;

export const typologySchema = z.enum(TYPOLOGIES);
export const ruleSeveritySchema = z.enum(RULE_SEVERITIES);
export const ruleRunStatusSchema = z.enum(RULE_RUN_STATUSES);
export const alertStatusSchema = z.enum(ALERT_STATUSES);

export const alertCloseReasonSchema = z.enum(ALERT_CLOSE_REASONS);
export type AlertCloseReason = z.infer<typeof alertCloseReasonSchema>;
export type AlertStatus = z.infer<typeof alertStatusSchema>;
export type Typology = z.infer<typeof typologySchema>;

export const CLOSE_NOTE_MIN_LENGTH = 10;
export const CLOSE_NOTE_MAX_LENGTH = 1000;

// Closing an alert as a false positive always records why.
export const closeAlertRequestSchema = z.object({
  reason: alertCloseReasonSchema,
  note: z
    .string()
    .trim()
    .min(CLOSE_NOTE_MIN_LENGTH, `Write at least ${CLOSE_NOTE_MIN_LENGTH} characters.`)
    .max(CLOSE_NOTE_MAX_LENGTH, `Write at most ${CLOSE_NOTE_MAX_LENGTH} characters.`),
});

export type CloseAlertRequest = z.infer<typeof closeAlertRequestSchema>;

export const ruleSchema = z.object({
  id: z.number().int(),
  code: z.string(),
  name: z.string(),
  typology: typologySchema,
  description: z.string(),
  severity: ruleSeveritySchema,
  enabled: z.boolean(),
  version: z.number().int(),
  params: z.record(z.string(), z.unknown()),
  updatedAt: isoDateTimeSchema,
});

export type Rule = z.infer<typeof ruleSchema>;

// Optional window for a manual run; without it the engine uses the 12 months up to the latest data.
export const ruleRunRequestSchema = z
  .object({
    from: isoDateTimeSchema.optional(),
    to: isoDateTimeSchema.optional(),
  })
  .refine((r) => (r.from === undefined) === (r.to === undefined), {
    message: "Give both `from` and `to`, or neither",
    path: ["from"],
  })
  .refine((r) => !r.from || !r.to || new Date(r.from) < new Date(r.to), {
    message: "`from` must be earlier than `to`",
    path: ["from"],
  });

export type RuleRunRequest = z.infer<typeof ruleRunRequestSchema>;

export const ruleRunSchema = z.object({
  id: z.number().int(),
  status: ruleRunStatusSchema,
  windowStart: isoDateTimeSchema,
  windowEnd: isoDateTimeSchema,
  alertsCreated: z.number().int(),
  triggeredById: z.number().int().nullable(),
  error: z.string().nullable(),
  startedAt: isoDateTimeSchema,
  finishedAt: isoDateTimeSchema.nullable(),
});

export type RuleRun = z.infer<typeof ruleRunSchema>;

// "activity" orders by the end of the activity period: one engine run creates all alerts at once.
export const ALERT_SORTS = ["score", "activity"] as const;
export const SORT_ORDERS = ["desc", "asc"] as const;
export const ALERT_ASSIGNEE_FILTERS = ["me", "none"] as const;

export const alertListQuerySchema = paginationQuerySchema
  .extend({
    status: alertStatusSchema.optional(),
    ruleCode: z
      .string()
      .regex(/^[A-Z0-9_]{2,40}$/)
      .optional(),
    typology: typologySchema.optional(),
    customerId: z.coerce.number().int().positive().optional(),
    minScore: z.coerce.number().int().min(0).max(100).optional(),
    assignee: z.enum(ALERT_ASSIGNEE_FILTERS).optional(),
    // Keeps alerts whose activity period overlaps this range; `periodFrom` inclusive, `periodTo` exclusive.
    periodFrom: isoDateTimeSchema.optional(),
    periodTo: isoDateTimeSchema.optional(),
    sort: z.enum(ALERT_SORTS).default("score"),
    order: z.enum(SORT_ORDERS).default("desc"),
  })
  .refine((q) => !q.periodFrom || !q.periodTo || new Date(q.periodFrom) < new Date(q.periodTo), {
    message: "`periodFrom` must be earlier than `periodTo`",
    path: ["periodFrom"],
  });

export type AlertListQuery = z.infer<typeof alertListQuerySchema>;

export const alertSummarySchema = z.object({
  id: z.number().int(),
  score: z.number().int().min(0).max(100),
  status: alertStatusSchema,
  assigneeId: z.number().int().nullable(),
  assigneeName: z.string().nullable(),
  summary: z.string(),
  periodStart: isoDateTimeSchema,
  periodEnd: isoDateTimeSchema,
  createdAt: isoDateTimeSchema,
  rule: z.object({
    code: z.string(),
    name: z.string(),
    typology: typologySchema,
    severity: ruleSeveritySchema,
  }),
  customer: z.object({
    id: z.number().int(),
    name: z.string(),
    country: z.string(),
    type: customerTypeSchema,
    riskRating: riskRatingSchema,
  }),
});

export type AlertSummary = z.infer<typeof alertSummarySchema>;

// Everything an analyst needs to judge the alert: the rule's metrics, its thresholds and the transactions.
export const alertDetailSchema = alertSummarySchema.extend({
  ruleVersion: z.number().int(),
  evidence: z.object({
    summary: z.string(),
    metrics: z.record(z.string(), z.union([z.string(), z.number()])),
    params: z.unknown(),
    // Transactions attached as evidence; for monthly and quarterly rules this is the largest few, not all.
    transactionCount: z.number().int(),
  }),
  transactions: z.array(transactionSchema),
  // The case this alert belongs to, once escalated.
  caseId: z.number().int().nullable(),
  // The alert that case was opened from, which names it; null for a case opened from a SAR.
  caseOriginAlertId: z.number().int().nullable(),
  // The SAR that escalated this alert.
  sarId: z.number().int().nullable(),
  // The customer's open case, which further alerts join.
  customerCase: z
    .object({
      id: z.number().int(),
      originAlertId: z.number().int().nullable(),
      assigneeId: z.number().int(),
      acceptsAlerts: z.boolean(),
    })
    .nullable(),
  // Set only for alerts closed as false positives.
  closure: z
    .object({
      reason: alertCloseReasonSchema,
      note: z.string(),
      closedByName: z.string(),
      closedAt: isoDateTimeSchema,
    })
    .nullable(),
});

export type AlertDetail = z.infer<typeof alertDetailSchema>;
