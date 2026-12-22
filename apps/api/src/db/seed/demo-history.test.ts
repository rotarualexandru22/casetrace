import { count, eq, sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { ensureRules } from "../../rules-engine/engine.js";
import { createDb } from "../client.js";
import { parseDatabaseUrl } from "../database-url.js";
import { runMigrations } from "../run-migrations.js";
import { auditLog, rules, ruleVersions } from "../schema.js";
import { clearDemoHistory } from "./demo-history.js";

// Runs on a database of its own, because it empties tables the other test files share.
describe("clearDemoHistory", () => {
  const shared = parseDatabaseUrl(inject("testDatabaseUrl"));
  const name = `${shared.pathname.slice(1)}_history`;
  const own = new URL(shared.toString());
  own.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: shared.toString() });
  let handle: ReturnType<typeof createDb> | undefined;

  beforeAll(async () => {
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${admin.escapeIdentifier(name)} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${admin.escapeIdentifier(name)}`);
    handle = createDb(own.toString());
    await runMigrations(handle.db);
  });

  afterAll(async () => {
    await handle?.pool.end();
    await admin.query(`DROP DATABASE IF EXISTS ${admin.escapeIdentifier(name)} WITH (FORCE)`);
    await admin.end();
  });

  it("empties the audit trail and restores default rules, with the audit guard back on", async () => {
    const db = handle!.db;
    await ensureRules(db);
    await db
      .insert(auditLog)
      .values({ action: "case.note_added", entityType: "case", entityId: "1" });
    // A visitor's threshold change: a second version of one rule.
    const [rule] = await db.select().from(rules).limit(1);
    await db.update(rules).set({ version: 2 }).where(eq(rules.id, rule!.id));
    await db
      .insert(ruleVersions)
      .values({ ruleId: rule!.id, version: 2, params: rule!.params, reason: "Visitor change." });

    await clearDemoHistory(db);
    await ensureRules(db);

    const [audit] = await db.select({ n: count() }).from(auditLog);
    expect(audit!.n).toBe(0);
    const restored = await db.select({ version: rules.version }).from(rules);
    expect(restored.length).toBeGreaterThan(0);
    expect(restored.every((r) => r.version === 1)).toBe(true);
    const versions = await db.select({ reason: ruleVersions.reason }).from(ruleVersions);
    expect(versions).toHaveLength(restored.length);
    expect(versions.every((v) => v.reason === "Default parameters.")).toBe(true);

    // The log is append-only again: neither a truncate nor a delete gets through.
    await expect(db.execute(sql`TRUNCATE audit_log`)).rejects.toThrow();
    await db.insert(auditLog).values({ action: "case.note_added", entityType: "case" });
    await expect(db.execute(sql`DELETE FROM audit_log`)).rejects.toThrow();
  });
});
