import { sql } from "drizzle-orm";
import { recordAudit } from "../../modules/audit/audit-service.js";
import type { Db } from "../client.js";

// Clears the audit trail, rule changes and the work built on rules, in one transaction that lifts
// and restores the audit log's truncate guard, then records the reset as the trail's first entry.
export async function clearDemoHistory(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`ALTER TABLE audit_log DISABLE TRIGGER audit_log_no_truncate`);
    await tx.execute(sql`TRUNCATE audit_log RESTART IDENTITY`);
    await tx.execute(sql`ALTER TABLE audit_log ENABLE TRIGGER audit_log_no_truncate`);
    // Listed in full, without CASCADE: a new table pointing here makes the reset fail, not vanish.
    await tx.execute(sql`
      TRUNCATE qa_reviews, case_submissions, case_red_flags, case_investigations, case_notes, rfis,
        sar_alerts, sars, case_alerts, cases, alert_transactions, alerts, rule_runs, rule_versions,
        rules
      RESTART IDENTITY
    `);
    await recordAudit(tx, { actorId: null, action: "demo.reset", entityType: "system" });
  });
}
