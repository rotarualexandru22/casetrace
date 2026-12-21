import { z } from "zod";
import { alertSummarySchema } from "./alerts.js";
import { userRoleSchema } from "./auth.js";
import { CASE_TEXT_MAX_LENGTH, CASE_TEXT_MIN_LENGTH, casePrioritySchema } from "./cases.js";
import { isoDateTimeSchema, paginationQuerySchema } from "./common.js";

// Who raised the SAR; everything except `analyst` is a referral from elsewhere in the bank.
export const REFERRAL_SOURCES = ["branch_staff", "customer_service", "other_team"] as const;
export const SAR_SOURCES = ["analyst", ...REFERRAL_SOURCES] as const;
export const SAR_STATUSES = ["draft", "queued", "assigned", "opened", "discarded"] as const;
export const SAR_VIEWS = ["queue", "todo", "mine", "all"] as const;
export const SAR_DESTINATIONS = ["me", "queue"] as const;

export const SAR_REQUIRED_SECTIONS = ["summary", "who", "locations", "reason"] as const;
export const SAR_OPTIONAL_SECTIONS = ["activity", "timing", "method"] as const;
export const SAR_SECTIONS = [...SAR_REQUIRED_SECTIONS, ...SAR_OPTIONAL_SECTIONS] as const;

export const sarSourceSchema = z.enum(SAR_SOURCES);
export const sarStatusSchema = z.enum(SAR_STATUSES);

export type SarSource = z.infer<typeof sarSourceSchema>;
export type SarStatus = z.infer<typeof sarStatusSchema>;
export type SarSection = (typeof SAR_SECTIONS)[number];

const storableText = z
  .string()
  .trim()
  .max(CASE_TEXT_MAX_LENGTH, `Write at most ${CASE_TEXT_MAX_LENGTH} characters.`)
  // PostgreSQL text cannot hold a NUL character.
  .refine((text) => !text.includes("\u0000"), "Remove unsupported characters.");

const requiredText = storableText.pipe(
  z.string().min(CASE_TEXT_MIN_LENGTH, `Write at least ${CASE_TEXT_MIN_LENGTH} characters.`),
);

// A draft may be incomplete.
export const sarSectionsSchema = z.object({
  summary: storableText,
  who: storableText,
  locations: storableText,
  reason: storableText,
  activity: storableText,
  timing: storableText,
  method: storableText,
});

export type SarSections = z.infer<typeof sarSectionsSchema>;

// A submitted SAR has every required section filled in.
export const completeSarSectionsSchema = sarSectionsSchema.extend({
  summary: requiredText,
  who: requiredText,
  locations: requiredText,
  reason: requiredText,
});

const idSchema = z.number().int().positive();

export const createSarRequestSchema = z.object({
  customerId: idSchema,
  alertIds: z
    .array(idSchema)
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length, "Each alert can be listed once.")
    .default([]),
  // Required when an admin records a referral; analysts raise SARs as themselves.
  source: z.enum(REFERRAL_SOURCES).optional(),
});

// The draft as the author last saw it, so newer text is never silently overwritten.
const versionSchema = isoDateTimeSchema;

export const saveSarRequestSchema = z.object({
  version: versionSchema,
  sections: sarSectionsSchema,
  // Used only without linked alerts; otherwise the highest alert score decides.
  priority: casePrioritySchema,
});

export const submitSarRequestSchema = z.object({
  version: versionSchema,
  sections: completeSarSectionsSchema,
  priority: casePrioritySchema,
  destination: z.enum(SAR_DESTINATIONS),
});

export const assignSarRequestSchema = z.object({ assigneeId: idSchema });

export type CreateSarRequest = z.infer<typeof createSarRequestSchema>;
export type SaveSarRequest = z.infer<typeof saveSarRequestSchema>;
export type SubmitSarRequest = z.infer<typeof submitSarRequestSchema>;
export type AssignSarRequest = z.infer<typeof assignSarRequestSchema>;

export const sarListQuerySchema = paginationQuerySchema.extend({
  // queue: waiting to be taken; todo: the caller's drafts and unopened SARs; mine: all the caller's;
  // all: every filed SAR.
  view: z.enum(SAR_VIEWS).default("queue"),
  status: sarStatusSchema.optional(),
  source: sarSourceSchema.optional(),
});

export type SarListQuery = z.infer<typeof sarListQuerySchema>;

export const sarSummarySchema = z.object({
  id: z.number().int(),
  status: sarStatusSchema,
  source: sarSourceSchema,
  priority: casePrioritySchema,
  summary: z.string(),
  customer: alertSummarySchema.shape.customer,
  authorId: z.number().int().nullable(),
  authorName: z.string().nullable(),
  assigneeId: z.number().int().nullable(),
  assigneeName: z.string().nullable(),
  caseId: z.number().int().nullable(),
  // The alert that case was opened from, which names it; null for a case opened from a SAR.
  caseOriginAlertId: z.number().int().nullable(),
  alertCount: z.number().int(),
  createdAt: isoDateTimeSchema,
  submittedAt: isoDateTimeSchema.nullable(),
});

export type SarSummary = z.infer<typeof sarSummarySchema>;

export const sarDetailSchema = sarSummarySchema.extend({
  version: versionSchema,
  sections: sarSectionsSchema,
  alerts: z.array(alertSummarySchema),
  // The customer's open case, which this SAR would join instead of opening another.
  customerCase: z
    .object({
      id: z.number().int(),
      originAlertId: z.number().int().nullable(),
      assigneeId: z.number().int(),
      acceptsSars: z.boolean(),
    })
    .nullable(),
});

export type SarDetail = z.infer<typeof sarDetailSchema>;

// The SARs a case investigates.
export const caseSarsSchema = z.object({ data: z.array(sarDetailSchema) });

// Staff as listed for admins, who choose an analyst to assign.
export const staffListSchema = z.object({
  data: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      role: userRoleSchema,
      isActive: z.boolean(),
    }),
  ),
});
