import { z } from "zod";
import { isoDateTimeSchema, paginationQuerySchema } from "./common.js";
import {
  casePrioritySchema,
  caseStatusSchema,
  explanationSchema,
  optionalTextSchema,
  rfiOutcomeSchema,
} from "./cases.js";

export const INVESTIGATION_OUTCOMES = ["close_after_review", "escalate"] as const;
export const RED_FLAG_ORIGINS = ["suggested", "manual"] as const;
export const RED_FLAG_DECISIONS = ["confirmed", "dismissed"] as const;
export const QA_RESULTS = ["approved", "returned"] as const;
export const QA_CHECKS = [
  "concerns_addressed",
  "facts_match",
  "profile_assessed",
  "rfi_assessed",
  "outcome_supported",
  "text_clear",
] as const;
export const QA_RETURN_REASONS = [
  "facts_wrong_or_missing",
  "analysis_insufficient",
  "rfi_needed",
  "outcome_not_supported",
  "narrative_unclear",
] as const;

// Red flags an analyst can confirm; a rule code marks those the platform can also check itself.
export const RED_FLAGS = [
  { code: "cash_below_threshold", typology: "structuring", rule: "STRUCTURING" },
  { code: "deposits_by_several_people", typology: "structuring", rule: null },
  { code: "rapid_pass_through", typology: "pass_through", rule: "PASS_THROUGH" },
  { code: "dormant_account_surge", typology: "pass_through", rule: null },
  { code: "many_unrelated_senders", typology: "funnel", rule: "FUNNEL" },
  { code: "references_do_not_fit", typology: "funnel", rule: null },
  {
    code: "listed_jurisdiction",
    typology: "high_risk_jurisdiction",
    rule: "HIGH_RISK_JURISDICTION",
  },
  { code: "unexplained_routing", typology: "high_risk_jurisdiction", rule: null },
  { code: "above_declared_activity", typology: "profile_deviation", rule: "PROFILE_DEVIATION" },
  { code: "no_economic_purpose", typology: "profile_deviation", rule: null },
  { code: "sudden_change", typology: "profile_deviation", rule: null },
  { code: "shell_company_pattern", typology: "shell_company", rule: "SHELL_COMPANY" },
  { code: "no_real_operations", typology: "shell_company", rule: null },
  { code: "p2p_to_crypto", typology: "p2p_crypto", rule: "P2P_CRYPTO" },
  { code: "unhosted_wallets", typology: "p2p_crypto", rule: null },
] as const;

export type RedFlagCode = (typeof RED_FLAGS)[number]["code"];

const redFlagCodes = RED_FLAGS.map((flag) => flag.code) as [RedFlagCode, ...RedFlagCode[]];

export const redFlagCodeSchema = z.enum(redFlagCodes);
export const investigationOutcomeSchema = z.enum(INVESTIGATION_OUTCOMES);
export const redFlagOriginSchema = z.enum(RED_FLAG_ORIGINS);
export const redFlagDecisionSchema = z.enum(RED_FLAG_DECISIONS);
export const qaResultSchema = z.enum(QA_RESULTS);
export const qaCheckSchema = z.enum(QA_CHECKS);
export const qaReturnReasonSchema = z.enum(QA_RETURN_REASONS);

export type InvestigationOutcome = z.infer<typeof investigationOutcomeSchema>;
export type RedFlagOrigin = z.infer<typeof redFlagOriginSchema>;
export type RedFlagDecision = z.infer<typeof redFlagDecisionSchema>;
export type QaResult = z.infer<typeof qaResultSchema>;
export type QaCheck = z.infer<typeof qaCheckSchema>;
export type QaReturnReason = z.infer<typeof qaReturnReasonSchema>;

// Longest review period, so one request cannot scan an unbounded history.
export const MAX_REVIEW_DAYS = 1100;
// A sender or receiver with this share of the money moved is highlighted.
export const CONCENTRATION_SHARE = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

// The saved copy a change was made on; null before the first save.
const versionSchema = isoDateTimeSchema.nullable();

const reviewDateSchema = z.iso
  .date("Choose a date.")
  .refine((date) => date >= "2000-01-01", "Choose a date from 2000 onwards.");

export const saveScopeRequestSchema = z
  .object({
    version: versionSchema,
    sarSummary: explanationSchema,
    periodFrom: reviewDateSchema,
    periodTo: reviewDateSchema,
  })
  .refine((scope) => scope.periodFrom <= scope.periodTo, {
    path: ["periodTo"],
    message: "The period ends before it starts.",
  })
  .refine(
    (scope) => Date.parse(scope.periodTo) - Date.parse(scope.periodFrom) < MAX_REVIEW_DAYS * DAY_MS,
    { path: ["periodTo"], message: `Review at most ${MAX_REVIEW_DAYS} days.` },
  );

export const saveAnalysisRequestSchema = z.object({
  version: versionSchema,
  analysis: explanationSchema,
});

export const saveDecisionRequestSchema = z.object({
  version: versionSchema,
  outcome: investigationOutcomeSchema,
  rationale: explanationSchema,
});

// A null decision takes the flag back to undecided.
export const decideRedFlagRequestSchema = z.object({
  decision: redFlagDecisionSchema.nullable(),
});

export const submitCaseRequestSchema = z.object({ version: isoDateTimeSchema });

export const qaReviewRequestSchema = z
  .object({
    submissionId: z.number().int().positive(),
    checklist: z.record(qaCheckSchema, z.enum(["pass", "fail"])),
    result: qaResultSchema,
    reasons: z.array(qaReturnReasonSchema).max(QA_RETURN_REASONS.length).default([]),
    comment: optionalTextSchema.default(""),
  })
  .superRefine((review, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (review.result === "approved") {
      if (Object.values(review.checklist).includes("fail")) {
        issue("result", "A case is approved only when every check passes.");
      }
      if (review.reasons.length) issue("reasons", "Reasons belong to a returned case.");
      return;
    }
    if (!review.reasons.length) issue("reasons", "Choose at least one reason.");
    if (!explanationSchema.safeParse(review.comment).success) {
      issue("comment", "Explain what has to change.");
    }
  });

export type SaveScopeRequest = z.infer<typeof saveScopeRequestSchema>;
export type SaveAnalysisRequest = z.infer<typeof saveAnalysisRequestSchema>;
export type SaveDecisionRequest = z.infer<typeof saveDecisionRequestSchema>;
export type DecideRedFlagRequest = z.infer<typeof decideRedFlagRequestSchema>;
export type SubmitCaseRequest = z.infer<typeof submitCaseRequestSchema>;
export type QaReviewRequest = z.infer<typeof qaReviewRequestSchema>;

const moneySchema = z.string();

export const partyShareSchema = z.object({
  // Cash movements, which have no counterparty, are grouped under one name.
  name: z.string(),
  country: z.string().nullable(),
  amount: moneySchema,
  transactionCount: z.number().int(),
  // Percentage of all money moved in the same direction.
  share: z.number().min(0).max(100),
});

export const scopeFiguresSchema = z.object({
  moneyIn: moneySchema,
  moneyOut: moneySchema,
  countIn: z.number().int(),
  countOut: z.number().int(),
  topSenders: z.array(partyShareSchema),
  topReceivers: z.array(partyShareSchema),
});

export type PartyShare = z.infer<typeof partyShareSchema>;
export type ScopeFigures = z.infer<typeof scopeFiguresSchema>;

export const redFlagStateSchema = z.object({
  code: redFlagCodeSchema,
  origin: redFlagOriginSchema,
  // What the check found, for suggested flags.
  evidence: z.string().nullable(),
  decision: redFlagDecisionSchema.nullable(),
});

export type RedFlagState = z.infer<typeof redFlagStateSchema>;

export const investigationSchema = z.object({
  version: versionSchema,
  sarSummary: z.string(),
  periodFrom: z.string().nullable(),
  periodTo: z.string().nullable(),
  analysis: z.string(),
  outcome: investigationOutcomeSchema.nullable(),
  rationale: z.string(),
  // Null until a review period is saved.
  scope: scopeFiguresSchema.nullable(),
  // Suggested flags and every flag the analyst decided on.
  redFlags: z.array(redFlagStateSchema),
  // Filed SARs of the customer not yet added to the case.
  waitingSarIds: z.array(z.number().int()),
  // What still blocks submission to QA.
  missing: z.array(z.string()),
});

export type Investigation = z.infer<typeof investigationSchema>;

export const submissionSnapshotSchema = z.object({
  sarSummary: z.string(),
  periodFrom: z.string(),
  periodTo: z.string(),
  scope: scopeFiguresSchema,
  redFlags: z.array(redFlagStateSchema),
  analysis: z.string(),
  outcome: investigationOutcomeSchema,
  rationale: z.string(),
  sars: z.array(z.object({ id: z.number().int(), summary: z.string() })),
  alerts: z.array(
    z.object({
      id: z.number().int(),
      ruleName: z.string(),
      score: z.number().int(),
      summary: z.string(),
    }),
  ),
  rfis: z.array(
    z.object({
      id: z.number().int(),
      outcome: rfiOutcomeSchema.nullable(),
      comment: z.string().nullable(),
    }),
  ),
});

export type SubmissionSnapshot = z.infer<typeof submissionSnapshotSchema>;

export const qaReviewSchema = z.object({
  reviewerName: z.string(),
  result: qaResultSchema,
  checklist: z.record(qaCheckSchema, z.enum(["pass", "fail"])),
  reasons: z.array(qaReturnReasonSchema),
  comment: z.string(),
  reviewedAt: isoDateTimeSchema,
});

export const submissionSchema = z.object({
  id: z.number().int(),
  version: z.number().int(),
  submittedByName: z.string(),
  submittedAt: isoDateTimeSchema,
  snapshot: submissionSnapshotSchema,
  review: qaReviewSchema.nullable(),
});

export type Submission = z.infer<typeof submissionSchema>;

export const caseSubmissionsSchema = z.object({
  // Newest first.
  submissions: z.array(submissionSchema),
  // Why the signed-in user cannot review the newest submission; null when they can.
  reviewBlock: z.string().nullable(),
});

export type CaseSubmissions = z.infer<typeof caseSubmissionsSchema>;

export const reviewQueueQuerySchema = paginationQuerySchema;

export const reviewQueueItemSchema = z.object({
  caseId: z.number().int(),
  // The alert that case was opened from, which names it; null for a case opened from a SAR.
  originAlertId: z.number().int().nullable(),
  customerName: z.string(),
  priority: casePrioritySchema,
  status: caseStatusSchema,
  ownerName: z.string(),
  version: z.number().int(),
  outcome: investigationOutcomeSchema,
  submittedAt: isoDateTimeSchema,
  slaDueAt: isoDateTimeSchema,
  slaBreached: z.boolean(),
});

export type ReviewQueueItem = z.infer<typeof reviewQueueItemSchema>;
export type ReviewQueueQuery = z.infer<typeof reviewQueueQuerySchema>;

export const auditEntrySchema = z.object({
  id: z.number().int(),
  at: isoDateTimeSchema,
  // Null for loaded demo data.
  actorName: z.string().nullable(),
  action: z.string(),
  entityType: z.enum(["case", "sar", "alert"]),
  entityId: z.number().int(),
});

export type AuditEntry = z.infer<typeof auditEntrySchema>;
export const auditQuerySchema = paginationQuerySchema;
export type AuditQuery = z.infer<typeof auditQuerySchema>;
