import { z } from "zod";

// Money travels as a decimal string ("1234.56") so no precision is lost in JSON.
export const decimalAmountSchema = z.string().regex(/^\d+\.\d{2}$/);

// ISO 8601 timestamp with an offset, e.g. "2026-10-31T12:00:00.000Z".
export const isoDateTimeSchema = z.iso.datetime({ offset: true });

export const countryCodeSchema = z.string().regex(/^[A-Z]{2}$/);

// Query parameters shared by every paginated list endpoint.
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

// Wraps an item schema in the standard paginated response envelope.
export function paginatedSchema<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
  });
}

export interface Paginated<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

// Error body returned by every failing API request.
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
