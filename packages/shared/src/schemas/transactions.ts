import { z } from "zod";
import {
  countryCodeSchema,
  decimalAmountSchema,
  isoDateTimeSchema,
  paginationQuerySchema,
} from "./common.js";

export const TRANSACTION_DIRECTIONS = ["in", "out"] as const;
export const TRANSACTION_CHANNELS = ["transfer", "card", "cash", "crypto", "p2p"] as const;
export const COUNTERPARTY_TYPES = [
  "individual",
  "business",
  "crypto_exchange",
  "utility_provider",
  "tax_authority",
] as const;

export const transactionDirectionSchema = z.enum(TRANSACTION_DIRECTIONS);
export const transactionChannelSchema = z.enum(TRANSACTION_CHANNELS);
export const counterpartyTypeSchema = z.enum(COUNTERPARTY_TYPES);

// Optional filters; `from` is inclusive and `to` exclusive.
export const transactionListQuerySchema = paginationQuerySchema
  .extend({
    from: isoDateTimeSchema.optional(),
    to: isoDateTimeSchema.optional(),
    channel: transactionChannelSchema.optional(),
    direction: transactionDirectionSchema.optional(),
  })
  .refine((q) => !q.from || !q.to || new Date(q.from) < new Date(q.to), {
    message: "`from` must be earlier than `to`",
    path: ["from"],
  });

export type TransactionListQuery = z.infer<typeof transactionListQuerySchema>;

export const counterpartySchema = z.object({
  id: z.number().int(),
  name: z.string(),
  country: countryCodeSchema,
  type: counterpartyTypeSchema,
});

export const transactionSchema = z.object({
  id: z.number().int(),
  accountId: z.number().int(),
  direction: transactionDirectionSchema,
  amount: decimalAmountSchema,
  currency: z.string().length(3),
  channel: transactionChannelSchema,
  reference: z.string(),
  bookedAt: isoDateTimeSchema,
  counterparty: counterpartySchema.nullable(),
});

export type Transaction = z.infer<typeof transactionSchema>;
