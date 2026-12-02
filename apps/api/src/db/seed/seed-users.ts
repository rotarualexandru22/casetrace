import type { UserRole } from "@casetrace/shared";
import { sql } from "drizzle-orm";
import { hashPassword } from "../../modules/auth/password.js";
import type { DbOrTx } from "../client.js";
import { users } from "../schema.js";

// Fictional staff on the reserved example.com domain; two analysts are needed for four-eyes review.
export const DEMO_USERS: { email: string; name: string; role: UserRole }[] = [
  { email: "analyst1@example.com", name: "Ana Analyst", role: "analyst" },
  { email: "analyst2@example.com", name: "Ben Analyst", role: "analyst" },
  { email: "qa@example.com", name: "Quinn Reviewer", role: "qa" },
  { email: "admin@example.com", name: "Ada Admin", role: "admin" },
];

const MIN_PASSWORD_LENGTH = 12;

// Reads DEMO_USER_PASSWORD and rejects missing or weak values.
export function getDemoPassword(source: NodeJS.ProcessEnv = process.env): string {
  const password = source.DEMO_USER_PASSWORD;
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `DEMO_USER_PASSWORD must be set in .env and be at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  }
  return password;
}

// Creates or updates the demo users; existing ids are kept so sessions and audit entries stay linked.
export async function seedUsers(db: DbOrTx, password: string): Promise<number> {
  for (const user of DEMO_USERS) {
    const passwordHash = await hashPassword(password);
    await db
      .insert(users)
      .values({ ...user, passwordHash })
      .onConflictDoUpdate({
        target: users.email,
        set: { name: user.name, role: user.role, passwordHash, isActive: true },
      });
  }
  const [row] = await db.select({ total: sql<number>`count(*)::int` }).from(users);
  return row?.total ?? 0;
}
