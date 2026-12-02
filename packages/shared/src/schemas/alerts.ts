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

export const typologySchema = z.enum(TYPOLOGIES);
export const ruleSeveritySchema = z.enum(RULE_SEVERITIES);
export const ruleRunStatusSchema = z.enum(RULE_RUN_STATUSES);
export const alertStatusSchema = z.enum(ALERT_STATUSES);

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

export const ALERT_SORTS = ["score", "newest"] as const;

export const alertListQuerySchema = paginationQuerySchema.extend({
  status: alertStatusSchema.optional(),
  ruleCode: z
    .string()
    .regex(/^[A-Z_]{2,40}$/)
    .optional(),
  typology: typologySchema.optional(),
  customerId: z.coerce.number().int().positive().optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  sort: z.enum(ALERT_SORTS).default("score"),
});

export type AlertListQuery = z.infer<typeof alertListQuerySchema>;

export const alertSummarySchema = z.object({
  id: z.number().int(),
  score: z.number().int().min(0).max(100),
  status: alertStatusSchema,
  assigneeId: z.number().int().nullable(),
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
});

export type AlertDetail = z.infer<typeof alertDetailSchema>;
