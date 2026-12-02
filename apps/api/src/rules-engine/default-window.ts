import { max } from "drizzle-orm";
import type { DbOrTx } from "../db/client.js";
import { transactions } from "../db/schema.js";
import type { DetectionWindow } from "./types.js";

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

// The 12 months up to the latest booked transaction (or now, if there are none).
export async function defaultWindow(db: DbOrTx): Promise<DetectionWindow> {
  const [row] = await db.select({ latest: max(transactions.bookedAt) }).from(transactions);
  const to = new Date((row?.latest ?? new Date()).getTime() + 1);
  return { from: new Date(to.getTime() - YEAR_MS), to };
}
