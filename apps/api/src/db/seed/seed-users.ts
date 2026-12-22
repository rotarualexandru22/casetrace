import type { UserRole } from "@casetrace/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import { hashPassword } from "../../modules/auth/password.js";
import type { DbOrTx } from "../client.js";
import { refreshTokens, users } from "../schema.js";

// Fictional staff on the reserved example.com domain; two analysts are needed for four-eyes review.
export const DEMO_USERS: { email: string; name: string; role: UserRole }[] = [
  { email: "analyst1@example.com", name: "Ana Analyst", role: "analyst" },
  { email: "analyst2@example.com", name: "Ben Analyst", role: "analyst" },
  { email: "qa@example.com", name: "Quinn Reviewer", role: "qa" },
  { email: "admin@example.com", name: "Ada Admin", role: "admin" },
];

const MIN_PASSWORD_LENGTH = 12;

// The analyst and QA password is public with the demo; the admin password is private.
export interface SeedPasswords {
  demo: string;
  admin: string;
}

function readPassword(source: NodeJS.ProcessEnv, name: string): string {
  const password = source[name];
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `${name} must be set in .env and be at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  }
  return password;
}

// Reads both seed passwords and rejects missing, weak or shared values.
export function getSeedPasswords(source: NodeJS.ProcessEnv = process.env): SeedPasswords {
  const demo = readPassword(source, "DEMO_USER_PASSWORD");
  const admin = readPassword(source, "ADMIN_USER_PASSWORD");
  if (admin === demo) {
    throw new Error("ADMIN_USER_PASSWORD must differ from DEMO_USER_PASSWORD, which is public.");
  }
  return { demo, admin };
}

// Creates or updates the demo users; existing ids are kept so audit entries stay linked.
// Admin sessions are ended, so nobody stays signed in with an earlier admin password.
export async function seedUsers(db: DbOrTx, passwords: SeedPasswords): Promise<number> {
  for (const user of DEMO_USERS) {
    const passwordHash = await hashPassword(
      user.role === "admin" ? passwords.admin : passwords.demo,
    );
    const [saved] = await db
      .insert(users)
      .values({ ...user, passwordHash })
      .onConflictDoUpdate({
        target: users.email,
        set: { name: user.name, role: user.role, passwordHash, isActive: true },
      })
      .returning({ id: users.id });
    if (user.role === "admin" && saved) {
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, saved.id), isNull(refreshTokens.revokedAt)));
    }
  }
  const [row] = await db.select({ total: sql<number>`count(*)::int` }).from(users);
  return row?.total ?? 0;
}
