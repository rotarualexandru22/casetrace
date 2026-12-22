import { z } from "zod";
import {
  countryCodeSchema,
  decimalAmountSchema,
  isoDateTimeSchema,
  paginationQuerySchema,
} from "./common.js";

export const CUSTOMER_TYPES = ["individual", "business"] as const;
export const RISK_RATINGS = ["low", "medium", "high"] as const;
export const ACCOUNT_STATUSES = ["active", "dormant", "closed"] as const;

export const customerTypeSchema = z.enum(CUSTOMER_TYPES);
export const riskRatingSchema = z.enum(RISK_RATINGS);
export const accountStatusSchema = z.enum(ACCOUNT_STATUSES);

export const customerListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  // "prefix" matches names, or a word in them, that start with the search; the default finds it anywhere.
  match: z.enum(["contains", "prefix"]).optional(),
  // Only customers that have at least one alert.
  withAlerts: z.enum(["true"]).optional(),
  country: countryCodeSchema.optional(),
  type: customerTypeSchema.optional(),
  riskRating: riskRatingSchema.optional(),
});

export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;

export const customerSummarySchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: customerTypeSchema,
  country: countryCodeSchema,
  riskRating: riskRatingSchema,
  declaredActivity: z.string(),
  expectedMonthlyVolume: decimalAmountSchema,
  onboardedAt: isoDateTimeSchema,
  // Home or registered office; the country is `country`. Missing until link data is loaded.
  address: z.object({ line: z.string(), postalCode: z.string(), city: z.string() }).nullable(),
});

export type CustomerSummary = z.infer<typeof customerSummarySchema>;

export const accountSchema = z.object({
  id: z.number().int(),
  iban: z.string(),
  currency: z.string().length(3),
  status: accountStatusSchema,
  openedAt: isoDateTimeSchema,
});

export const customerDetailSchema = customerSummarySchema.extend({
  accounts: z.array(accountSchema),
});

export type CustomerDetail = z.infer<typeof customerDetailSchema>;
