import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx } from "../db/client.js";
import type { DetectionWindow } from "./types.js";

// Restricts a query to the window's customers when a list is given; values stay bind parameters.
export function customerFilter(window: DetectionWindow, column: SQL): SQL {
  if (!window.customerIds) return sql``;
  if (window.customerIds.length === 0) return sql`AND FALSE`;
  return sql`AND ${column} IN ${window.customerIds}`;
}

// Runs a raw query and validates every row, so a typo in SQL fails loudly instead of silently.
export async function queryRows<T>(db: DbOrTx, query: SQL, row: z.ZodType<T>): Promise<T[]> {
  const result = await db.execute(query);
  return z.array(row).parse(result.rows);
}

// Postgres returns bigint and numeric as strings; these keep that explicit.
export const idList = z.array(z.coerce.number().int());
export const decimal = z.string().regex(/^-?\d+(\.\d+)?$/);

// Formats a decimal string as euros for alert summaries, e.g. "38120.5" -> "€38,120.50".
export function euros(amount: string): string {
  const [whole = "0", fraction = ""] = amount.replace("-", "").split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${amount.startsWith("-") ? "-" : ""}€${grouped}.${fraction.padEnd(2, "0").slice(0, 2)}`;
}

// Escapes regex metacharacters so keywords are matched literally inside a Postgres regex.
export function regexLiteral(word: string): string {
  return word.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}

// Keeps a computed score inside the 0–100 range stored on alerts.
export function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}
