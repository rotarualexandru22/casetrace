import { sql } from "drizzle-orm";
import type { Db } from "../client.js";

// Clears what a demo visitor can leave behind outside the seeded tables: the audit trail and rule
// changes. The audit log refuses a truncate, so its guard is lifted for this one statement and
// restored in the same transaction; any failure rolls everything back with the guard in place.
export async function clearDemoHistory(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`ALTER TABLE audit_log DISABLE TRIGGER audit_log_no_truncate`);
    await tx.execute(sql`TRUNCATE audit_log RESTART IDENTITY`);
    await tx.execute(sql`ALTER TABLE audit_log ENABLE TRIGGER audit_log_no_truncate`);
    // Rules come back with their default parameters; alerts and runs that point at them go too.
    await tx.execute(sql`TRUNCATE rule_versions, rules RESTART IDENTITY CASCADE`);
  });
}
