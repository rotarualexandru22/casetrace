import { z } from "zod";
import { caseStatusSchema } from "./cases.js";
import { countryCodeSchema, decimalAmountSchema } from "./common.js";
import { customerTypeSchema, riskRatingSchema } from "./customers.js";

export const RELATED_PARTY_ROLES = ["director", "owner"] as const;
export const relatedPartyRoleSchema = z.enum(RELATED_PARTY_ROLES);
export type RelatedPartyRole = z.infer<typeof relatedPartyRoleSchema>;

// A counterparty counts as a link only when it serves at most this many customers.
export const SHARED_COUNTERPARTY_MAX_CUSTOMERS = 3;

const flowSchema = z.object({ paid: decimalAmountSchema, received: decimalAmountSchema });

// Why two customers are linked; every link carries its reason.
export const linkReasonSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("shared_address"),
    addressLine: z.string(),
    postalCode: z.string(),
    city: z.string(),
    country: countryCodeSchema,
  }),
  z.object({
    kind: z.literal("shared_related_party"),
    name: z.string(),
    subjectRoles: z.array(relatedPartyRoleSchema).min(1),
    linkedRoles: z.array(relatedPartyRoleSchema).min(1),
  }),
  z.object({
    kind: z.literal("shared_counterparty"),
    counterpartyName: z.string(),
    counterpartyCountry: countryCodeSchema,
    // Totals over the whole history, for the subject and for the linked customer.
    subject: flowSchema,
    linked: flowSchema,
  }),
]);

export type LinkReason = z.infer<typeof linkReasonSchema>;

export const linkedCustomerSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: customerTypeSchema,
  country: countryCodeSchema,
  riskRating: riskRatingSchema,
  // Unreviewed or in review.
  openAlerts: z.number().int().min(0),
  // The open case if there is one, otherwise the most recently opened one.
  case: z
    .object({
      id: z.number().int(),
      originAlertId: z.number().int().nullable(),
      status: caseStatusSchema,
    })
    .nullable(),
  reasons: z.array(linkReasonSchema).min(1),
});

export type LinkedCustomer = z.infer<typeof linkedCustomerSchema>;

export const customerLinksSchema = z.object({
  customerId: z.number().int(),
  data: z.array(linkedCustomerSchema),
});

export type CustomerLinks = z.infer<typeof customerLinksSchema>;
