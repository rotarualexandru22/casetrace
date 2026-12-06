import { asc, desc, eq, sql } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import { ruleRuns, rules, ruleVersions, users } from "../../db/schema.js";

export type StoredRule = typeof rules.$inferSelect;

export function listRules(db: DbOrTx) {
  return db.select().from(rules).orderBy(asc(rules.id));
}

export function listRecentRuns(db: DbOrTx, limit: number) {
  return db.select().from(ruleRuns).orderBy(desc(ruleRuns.id)).limit(limit);
}

export async function findRuleByCode(db: DbOrTx, code: string): Promise<StoredRule | undefined> {
  const [row] = await db.select().from(rules).where(eq(rules.code, code));
  return row;
}

// Locks the rule row for the rest of the transaction, so two edits cannot both pass the version check.
export async function lockRuleByCode(db: DbOrTx, code: string): Promise<StoredRule | undefined> {
  const [row] = await db.select().from(rules).where(eq(rules.code, code)).for("update");
  return row;
}

export function listRuleVersions(db: DbOrTx, ruleId: number) {
  return db
    .select({
      version: ruleVersions.version,
      params: ruleVersions.params,
      reason: ruleVersions.reason,
      changedByName: users.name,
      createdAt: ruleVersions.createdAt,
    })
    .from(ruleVersions)
    .leftJoin(users, eq(users.id, ruleVersions.changedById))
    .where(eq(ruleVersions.ruleId, ruleId))
    .orderBy(desc(ruleVersions.version));
}

// Stores new params as the next version and records that version in the history.
export async function saveRuleVersion(
  db: DbOrTx,
  rule: StoredRule,
  params: unknown,
  reason: string,
  changedById: number,
): Promise<number> {
  const version = rule.version + 1;
  await db
    .update(rules)
    .set({ params, version, updatedAt: sql`now()` })
    .where(eq(rules.id, rule.id));
  await db.insert(ruleVersions).values({ ruleId: rule.id, version, params, reason, changedById });
  return version;
}
