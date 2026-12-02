import { z } from "zod";
import { HttpError } from "./http-error.js";

const idSchema = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

// Parses a numeric id from the URL; anything else is treated as "not found".
export function parseIdParam(value: unknown): number {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw HttpError.notFound();
  return parsed.data;
}
