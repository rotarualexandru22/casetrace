import { asc, desc } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import { ruleRuns, rules } from "../../db/schema.js";

export function listRules(db: DbOrTx) {
  return db.select().from(rules).orderBy(asc(rules.id));
}

export function listRecentRuns(db: DbOrTx, limit: number) {
  return db.select().from(ruleRuns).orderBy(desc(ruleRuns.id)).limit(limit);
}
