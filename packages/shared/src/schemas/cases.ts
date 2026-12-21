import { z } from "zod";
import { alertSummarySchema } from "./alerts.js";
import { isoDateTimeSchema, paginationQuerySchema } from "./common.js";
import { customerDetailSchema } from "./customers.js";
import { transactionSchema } from "./transactions.js";

export const CASE_STATUSES = [
  "open",
  "in_progress",
  "pending_rfi",
  "pending_qa",
  "closed_reviewed",
  "closed_escalated",
] as const;
export const CASE_PRIORITIES = ["low", "medium", "high"] as const;
export const RFI_OUTCOMES = ["satisfactory", "insufficient", "no_response"] as const;
// Where an RFI stands, derived from its recorded dates.
export const RFI_STAGES = [
  "waiting",
  "first_reminder_due",
  "final_reminder_due",
  "decision_due",
  "reply_received",
  "closed",
] as const;
export const SIMULATED_REPLIES = ["complete", "partial", "evasive"] as const;

export const caseStatusSchema = z.enum(CASE_STATUSES);
export const casePrioritySchema = z.enum(CASE_PRIORITIES);
export const rfiOutcomeSchema = z.enum(RFI_OUTCOMES);
export const rfiStageSchema = z.enum(RFI_STAGES);

export type CaseStatus = z.infer<typeof caseStatusSchema>;
export type CasePriority = z.infer<typeof casePrioritySchema>;
export type RfiOutcome = z.infer<typeof rfiOutcomeSchema>;
export type RfiStage = z.infer<typeof rfiStageSchema>;

export const CASE_TEXT_MIN_LENGTH = 10;
export const CASE_TEXT_MAX_LENGTH = 4000;
export const MAX_ALERTS_PER_REQUEST = 50;

// Free text bounded for storage; it may be empty.
export const optionalTextSchema = z
  .string()
  .trim()
  .max(CASE_TEXT_MAX_LENGTH, `Write at most ${CASE_TEXT_MAX_LENGTH} characters.`)
  // PostgreSQL text cannot hold a NUL character.
  .refine((text) => !text.includes("\u0000"), "Remove unsupported characters.");

// Free text that explains a step: long enough to mean something.
export const explanationSchema = optionalTextSchema.pipe(
  z.string().min(CASE_TEXT_MIN_LENGTH, `Write at least ${CASE_TEXT_MIN_LENGTH} characters.`),
);

const alertIdsSchema = z
  .array(z.number().int().positive())
  .min(1, "Choose at least one alert.")
  .max(MAX_ALERTS_PER_REQUEST)
  .refine((ids) => new Set(ids).size === ids.length, "Each alert can be listed once.");

export const addCaseAlertsRequestSchema = z.object({ alertIds: alertIdsSchema });
export const changePriorityRequestSchema = z.object({
  priority: casePrioritySchema,
  reason: explanationSchema,
});
export const caseNoteRequestSchema = z.object({ body: explanationSchema });
export const sendRfiRequestSchema = z.object({ questions: explanationSchema });
export const rfiResponseRequestSchema = z.object({ response: explanationSchema });
export const simulateReplyRequestSchema = z.object({ reply: z.enum(SIMULATED_REPLIES) });
export const rfiReminderRequestSchema = z.object({ reminder: z.enum(["first", "final"]) });
export const rfiDecisionRequestSchema = z.object({
  outcome: rfiOutcomeSchema,
  comment: explanationSchema,
});

export type AddCaseAlertsRequest = z.infer<typeof addCaseAlertsRequestSchema>;
export type ChangePriorityRequest = z.infer<typeof changePriorityRequestSchema>;
export type CaseNoteRequest = z.infer<typeof caseNoteRequestSchema>;
export type SendRfiRequest = z.infer<typeof sendRfiRequestSchema>;
export type RfiResponseRequest = z.infer<typeof rfiResponseRequestSchema>;
export type SimulateReplyRequest = z.infer<typeof simulateReplyRequestSchema>;
export type RfiReminderRequest = z.infer<typeof rfiReminderRequestSchema>;
export type RfiDecisionRequest = z.infer<typeof rfiDecisionRequestSchema>;

export const caseListQuerySchema = paginationQuerySchema.extend({
  status: caseStatusSchema.optional(),
  priority: casePrioritySchema.optional(),
  assignee: z.enum(["me"]).optional(),
  // Only cases still being investigated, so not waiting for QA and not closed.
  active: z.enum(["true"]).optional(),
  customerId: z.coerce.number().int().positive().optional(),
  // Only open cases past their SLA due date.
  breached: z.enum(["true"]).optional(),
});

export type CaseListQuery = z.infer<typeof caseListQuerySchema>;

export const caseSummarySchema = z.object({
  id: z.number().int(),
  // The alert the case was opened from, which names it (AL-0030); null for cases opened from a SAR.
  originAlertId: z.number().int().nullable(),
  status: caseStatusSchema,
  priority: casePrioritySchema,
  assigneeId: z.number().int(),
  assigneeName: z.string(),
  customer: alertSummarySchema.shape.customer,
  alertCount: z.number().int(),
  highestScore: z.number().int(),
  openedAt: isoDateTimeSchema,
  slaDueAt: isoDateTimeSchema,
  daysOpen: z.number().int().min(0),
  slaBreached: z.boolean(),
  // True while a case that QA sent back is being reworked.
  returned: z.boolean(),
  // Stage of the RFI still awaiting a decision, if any.
  rfiStage: rfiStageSchema.nullable(),
});

export type CaseSummary = z.infer<typeof caseSummarySchema>;

export const rfiSchema = z.object({
  id: z.number().int(),
  questions: z.string(),
  sentByName: z.string(),
  sentAt: isoDateTimeSchema,
  firstReminderDueAt: isoDateTimeSchema,
  firstReminderAt: isoDateTimeSchema.nullable(),
  finalReminderDueAt: isoDateTimeSchema,
  finalReminderAt: isoDateTimeSchema.nullable(),
  dueAt: isoDateTimeSchema,
  response: z.string().nullable(),
  respondedAt: isoDateTimeSchema.nullable(),
  responseSimulated: z.boolean(),
  outcome: rfiOutcomeSchema.nullable(),
  decisionComment: z.string().nullable(),
  decidedAt: isoDateTimeSchema.nullable(),
  stage: rfiStageSchema,
  overdue: z.boolean(),
});

export type Rfi = z.infer<typeof rfiSchema>;

export const caseNoteSchema = z.object({
  id: z.number().int(),
  authorName: z.string(),
  body: z.string(),
  createdAt: isoDateTimeSchema,
});

export type CaseNote = z.infer<typeof caseNoteSchema>;

export const caseDetailSchema = caseSummarySchema.extend({
  profile: customerDetailSchema,
  alerts: z.array(alertSummarySchema),
  notes: z.array(caseNoteSchema),
  rfis: z.array(rfiSchema),
});

export type CaseDetail = z.infer<typeof caseDetailSchema>;

export const caseTransactionQuerySchema = paginationQuerySchema.extend({
  flagged: z.enum(["true"]).optional(),
});

export type CaseTransactionQuery = z.infer<typeof caseTransactionQuerySchema>;

// A timeline entry: the transaction and the case alerts that flagged it.
export const caseTransactionSchema = transactionSchema.extend({
  alertIds: z.array(z.number().int()),
});

export type CaseTransaction = z.infer<typeof caseTransactionSchema>;

// Account activity since an RFI was sent, reviewed before deciding on it.
export const rfiActivitySchema = z.object({
  since: isoDateTimeSchema,
  transactionCount: z.number().int(),
  alertCount: z.number().int(),
  // Newest transactions since the RFI; when there are none, the newest after the flagged period.
  transactions: z.array(transactionSchema),
  sinceRfi: z.boolean(),
});

export type RfiActivity = z.infer<typeof rfiActivitySchema>;
