import { and, eq, isNull } from "drizzle-orm";
import type { DbOrTx, Tx } from "../../db/client.js";
import { refreshTokens } from "../../db/schema.js";

export async function insertRefreshToken(
  db: DbOrTx,
  token: { userId: number; tokenHash: string; familyId: string; expiresAt: Date },
): Promise<number> {
  const [row] = await db.insert(refreshTokens).values(token).returning({ id: refreshTokens.id });
  if (!row) throw new Error("Refresh token insert returned no row");
  return row.id;
}

// Locks the token row so two concurrent refreshes cannot both use it.
export async function findRefreshTokenForUpdate(tx: Tx, tokenHash: string) {
  const [row] = await tx
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1)
    .for("update");
  return row;
}

export async function findRefreshToken(db: DbOrTx, tokenHash: string) {
  const [row] = await db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);
  return row;
}

export async function markTokenReplaced(
  db: DbOrTx,
  id: number,
  replacedById: number,
): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date(), replacedById })
    .where(eq(refreshTokens.id, id));
}

// Revokes every still-valid token from one login, ending that session everywhere.
export async function revokeFamily(db: DbOrTx, familyId: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
}
