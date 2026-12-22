import { count, eq, sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { ensureRules } from "../../rules-engine/engine.js";
import { createDb } from "../client.js";
import { parseDatabaseUrl } from "../database-url.js";
import { runMigrations } from "../run-migrations.js";
import { auditLog, refreshTokens, rules, ruleVersions, users } from "../schema.js";
import { clearDemoHistory } from "./demo-history.js";
import { seedUsers } from "./seed-users.js";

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

  const total = async (table: "audit_log" | "alerts" | "cases" | "users" | "refresh_tokens") =>
    Number(
      (await handle!.db.execute(sql.raw(`SELECT count(*)::int AS n FROM ${table}`))).rows[0]!.n,
    );

  beforeAll(async () => {
    const db = handle!.db;
    await seedUsers(db, { demo: "demo-password-for-tests", admin: "admin-password-for-tests" });
    await ensureRules(db);
    const [user] = await db.select({ id: users.id }).from(users).limit(1);
    await db.insert(refreshTokens).values({
      userId: user!.id,
      tokenHash: "hash",
      familyId: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await db
      .insert(auditLog)
      .values({ action: "case.note_added", entityType: "case", entityId: "1" });
    // A visitor's threshold change: a second version of one rule.
    const [rule] = await db.select().from(rules).limit(1);
    await db.update(rules).set({ version: 2 }).where(eq(rules.id, rule!.id));
    await db
      .insert(ruleVersions)
      .values({ ruleId: rule!.id, version: 2, params: rule!.params, reason: "Visitor change." });
  });

  it("changes nothing and keeps the audit guard when a statement fails", async () => {
    const db = handle!.db;
    await db.execute(sql`
      CREATE TRIGGER fail_truncate BEFORE TRUNCATE ON rule_versions
      FOR EACH STATEMENT EXECUTE FUNCTION reject_record_change()`);
    await expect(clearDemoHistory(db)).rejects.toThrow();
    await db.execute(sql`DROP TRIGGER fail_truncate ON rule_versions`);

    expect(await total("audit_log")).toBe(1);
    const [changed] = await db.select({ n: count() }).from(rules).where(eq(rules.version, 2));
    expect(changed!.n).toBe(1);
    await expect(db.execute(sql`TRUNCATE audit_log`)).rejects.toThrow();
  });

  it("clears the trail and rule changes, records the reset and keeps users signed in", async () => {
    const db = handle!.db;
    const before = { users: await total("users"), tokens: await total("refresh_tokens") };

    await clearDemoHistory(db);
    await ensureRules(db);

    const trail = await db.select({ action: auditLog.action }).from(auditLog);
    expect(trail.map((entry) => entry.action)).toEqual(["demo.reset"]);
    const restored = await db.select({ version: rules.version }).from(rules);
    expect(restored.length).toBeGreaterThan(0);
    expect(restored.every((r) => r.version === 1)).toBe(true);
    const versions = await db.select({ reason: ruleVersions.reason }).from(ruleVersions);
    expect(versions).toHaveLength(restored.length);
    expect(versions.every((v) => v.reason === "Default parameters.")).toBe(true);
    expect(await total("alerts")).toBe(0);
    expect(await total("cases")).toBe(0);
    expect({ users: await total("users"), tokens: await total("refresh_tokens") }).toEqual(before);

    // The log is append-only again: neither a truncate nor a delete gets through.
    await expect(db.execute(sql`TRUNCATE audit_log`)).rejects.toThrow();
    await expect(db.execute(sql`DELETE FROM audit_log`)).rejects.toThrow();
  });
});
