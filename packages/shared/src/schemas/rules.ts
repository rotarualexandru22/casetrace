import { z } from "zod";
import { ruleSchema } from "./alerts.js";
import { isoDateTimeSchema } from "./common.js";

export const RULE_PARAM_UNITS = ["EUR", "days", "hours", "count", "share", "times"] as const;

const fieldBase = {
  key: z.string(),
  title: z.string(),
  description: z.string().optional(),
  unit: z.enum(RULE_PARAM_UNITS).optional(),
};

// One editable parameter of a rule, derived from the rule's own validation schema.
export const ruleParamFieldSchema = z.discriminatedUnion("kind", [
  z.object({
    ...fieldBase,
    kind: z.literal("number"),
    integer: z.boolean(),
    minimum: z.number().optional(),
    maximum: z.number().optional(),
    exclusiveMinimum: z.number().optional(),
    exclusiveMaximum: z.number().optional(),
  }),
  z.object({
    ...fieldBase,
    kind: z.literal("choices"),
    options: z.array(z.string()).min(1),
    minItems: z.number().int().optional(),
  }),
  z.object({
    ...fieldBase,
    kind: z.literal("list"),
    pattern: z.string().optional(),
    minItems: z.number().int().optional(),
    maxItems: z.number().int().optional(),
  }),
  z.object({ ...fieldBase, kind: z.literal("date") }),
]);

export type RuleParamField = z.infer<typeof ruleParamFieldSchema>;

export const ruleVersionSchema = z.object({
  version: z.number().int().positive(),
  params: z.record(z.string(), z.unknown()),
  reason: z.string(),
  changedByName: z.string().nullable(),
  createdAt: isoDateTimeSchema,
});

export type RuleVersion = z.infer<typeof ruleVersionSchema>;

export const ruleDetailSchema = ruleSchema.extend({
  defaultParams: z.record(z.string(), z.unknown()),
  fields: z.array(ruleParamFieldSchema),
  updatedAt: isoDateTimeSchema,
  // Newest first.
  versions: z.array(ruleVersionSchema),
});

export type RuleDetail = z.infer<typeof ruleDetailSchema>;

export const RULE_CHANGE_REASON_MIN_LENGTH = 10;
export const RULE_CHANGE_REASON_MAX_LENGTH = 500;

// Params are checked against the rule's own schema by the API; here only the envelope is checked.
export const updateRuleParamsRequestSchema = z.object({
  params: z.record(z.string(), z.unknown()),
  expectedVersion: z.number().int().positive(),
  reason: z
    .string()
    .trim()
    .min(
      RULE_CHANGE_REASON_MIN_LENGTH,
      `Write at least ${RULE_CHANGE_REASON_MIN_LENGTH} characters.`,
    )
    .max(
      RULE_CHANGE_REASON_MAX_LENGTH,
      `Write at most ${RULE_CHANGE_REASON_MAX_LENGTH} characters.`,
    ),
});

export type UpdateRuleParamsRequest = z.infer<typeof updateRuleParamsRequestSchema>;

export const dryRunRequestSchema = z.object({
  params: z.record(z.string(), z.unknown()),
});

export type DryRunRequest = z.infer<typeof dryRunRequestSchema>;

// Backtest counts against the synthetic ground truth, per customer. Rates are null when undefined.
export const backtestFiguresSchema = z.object({
  alerts: z.number().int().min(0),
  customersFlagged: z.number().int().min(0),
  truePositives: z.number().int().min(0),
  otherTypology: z.number().int().min(0),
  falsePositives: z.number().int().min(0),
  labelled: z.number().int().min(0),
  precision: z.number().min(0).max(1).nullable(),
  recall: z.number().min(0).max(1).nullable(),
});

export type BacktestFigures = z.infer<typeof backtestFiguresSchema>;

export const dryRunFiguresSchema = backtestFiguresSchema.extend({
  // Hits whose dedupe key is not stored yet: what a real run would add.
  newAlerts: z.number().int().min(0),
});

export type DryRunFigures = z.infer<typeof dryRunFiguresSchema>;

export const dryRunResultSchema = z.object({
  code: z.string(),
  windowStart: isoDateTimeSchema,
  windowEnd: isoDateTimeSchema,
  current: dryRunFiguresSchema,
  proposed: dryRunFiguresSchema,
  durationMs: z.number().int().min(0),
});

export type DryRunResult = z.infer<typeof dryRunResultSchema>;

// Figures of the alerts already stored, all versions, per rule.
export const rulePerformanceSchema = z.object({
  data: z.array(z.object({ code: z.string(), figures: backtestFiguresSchema })),
});

export type RulePerformance = z.infer<typeof rulePerformanceSchema>;
