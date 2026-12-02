import type { SessionUser } from "@casetrace/shared";
import { asc, eq } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import { users } from "../../db/schema.js";

const sessionColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
};

export async function findUserByEmail(db: DbOrTx, email: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return user;
}

// Returns the public view of an active user, or undefined if missing or deactivated.
export async function findActiveSessionUser(
  db: DbOrTx,
  id: number,
): Promise<SessionUser | undefined> {
  const [user] = await db
    .select({ ...sessionColumns, isActive: users.isActive })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!user?.isActive) return undefined;
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

export function listUsers(db: DbOrTx) {
  return db
    .select({ ...sessionColumns, isActive: users.isActive, lastLoginAt: users.lastLoginAt })
    .from(users)
    .orderBy(asc(users.id));
}

export async function recordLogin(db: DbOrTx, id: number): Promise<void> {
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, id));
}
