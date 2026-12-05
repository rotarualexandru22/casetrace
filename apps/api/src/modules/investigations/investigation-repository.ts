import { redFlagCodeSchema, type RedFlagCode } from "@casetrace/shared";
import { and, asc, eq } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import { caseInvestigations, caseRedFlags } from "../../db/schema.js";

export async function findInvestigation(db: DbOrTx, caseId: number) {
  const [row] = await db
    .select()
    .from(caseInvestigations)
    .where(eq(caseInvestigations.caseId, caseId));
  return row;
}

// Creates or updates the case's investigation and moves its version on.
export async function upsertInvestigation(
  db: DbOrTx,
  caseId: number,
  changes: Partial<typeof caseInvestigations.$inferInsert>,
): Promise<void> {
  const values = { ...changes, updatedAt: new Date() };
  await db
    .insert(caseInvestigations)
    .values({ ...values, caseId })
    .onConflictDoUpdate({ target: caseInvestigations.caseId, set: values });
}

export async function listDecidedFlags(db: DbOrTx, caseId: number) {
  const rows = await db
    .select()
    .from(caseRedFlags)
    .where(eq(caseRedFlags.caseId, caseId))
    .orderBy(asc(caseRedFlags.code));
  return rows.map((row) => ({ ...row, code: redFlagCodeSchema.parse(row.code) }));
}

export async function upsertFlag(db: DbOrTx, values: typeof caseRedFlags.$inferInsert) {
  await db
    .insert(caseRedFlags)
    .values(values)
    .onConflictDoUpdate({
      target: [caseRedFlags.caseId, caseRedFlags.code],
      set: { ...values, decidedAt: new Date() },
    });
}

// Removes decisions on suggested flags and returns their codes.
export async function deleteSuggestedFlags(db: DbOrTx, caseId: number): Promise<string[]> {
  const rows = await db
    .delete(caseRedFlags)
    .where(and(eq(caseRedFlags.caseId, caseId), eq(caseRedFlags.origin, "suggested")))
    .returning({ code: caseRedFlags.code });
  return rows.map((row) => row.code);
}

export async function deleteFlag(db: DbOrTx, caseId: number, code: RedFlagCode) {
  await db
    .delete(caseRedFlags)
    .where(and(eq(caseRedFlags.caseId, caseId), eq(caseRedFlags.code, code)));
}
