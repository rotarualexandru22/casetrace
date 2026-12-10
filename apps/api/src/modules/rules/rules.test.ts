import { count, desc, eq, inArray } from "drizzle-orm";
import pg from "pg";
import type { Agent } from "supertest";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { alerts, auditLog, ruleRuns, rules, syntheticLabels } from "../../db/schema.js";
import { ensureRules, runRules } from "../../rules-engine/engine.js";
import { findRule, RULES } from "../../rules-engine/registry.js";
import { addTransactions, makeCustomer, windowFor } from "../../test/factory.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";
import { dryRunRule } from "./dry-run.js";
import { describeParams } from "./rule-fields.js";
import { RULE_ACTIONS_PER_MINUTE } from "./rule-routes.js";

const structuring = findRule("STRUCTURING")!;
const defaults = structuring.defaultParams as Record<string, unknown>;
const REASON = "Tuning test: fewer deposits needed.";

// Three deposits just below €10,000 within three days: a structuring hit at default params.
async function customerWithDeposits(t: TestApp): Promise<number> {
  const { customerId, accountId } = await makeCustomer(t.ctx.db);
  await addTransactions(
    t.ctx.db,
    ["05", "06", "07"].map((day) => ({
      accountId,
      direction: "in" as const,
      amount: "9500.00",
      at: `2026-03-${day}T09:00:00Z`,
      channel: "cash" as const,
    })),
  );
  return customerId;
}

async function currentVersion(t: TestApp): Promise<number> {
  const [row] = await t.ctx.db.select().from(rules).where(eq(rules.code, "STRUCTURING"));
  return row?.version ?? 0;
}

describe("rule parameters", () => {
  let t: TestApp;
  let admin: Agent;
  let analyst: Agent;

  beforeAll(async () => {
    t = createTestApp();
    await ensureRules(t.ctx.db);
    admin = await signedInAgent(t.app, ROLE_EMAILS.admin);
    analyst = await signedInAgent(t.app, ROLE_EMAILS.analyst);
  });

  afterAll(async () => {
    // Other test files share this database; a 422 here means the defaults are already in use.
    await admin.put("/api/rules/STRUCTURING/params").send({
      params: defaults,
      expectedVersion: await currentVersion(t),
      reason: "Restore defaults after tests.",
    });
    await t.close();
  });

  it("describes every rule's parameters, and the defaults pass the tightened bounds", () => {
    for (const rule of RULES) {
      const fields = describeParams(rule);
      expect(fields.map((f) => f.key)).toEqual(Object.keys(rule.defaultParams as object));
      expect(fields.every((f) => f.title !== f.key)).toBe(true);
      expect(() => rule.parseParams(rule.defaultParams)).not.toThrow();
    }
  });

  it("lets only admins read the editor, change params, dry run and see performance", async () => {
    for (const agent of [analyst, await signedInAgent(t.app, ROLE_EMAILS.qa)]) {
      expect((await agent.get("/api/rules/STRUCTURING")).status).toBe(403);
      expect((await agent.put("/api/rules/STRUCTURING/params").send({})).status).toBe(403);
      expect((await agent.post("/api/rules/STRUCTURING/dry-run").send({})).status).toBe(403);
      expect((await agent.get("/api/rules/performance")).status).toBe(403);
    }
    expect((await analyst.get("/api/rules")).status).toBe(200);
  });

  it("returns the rule with its fields and version history", async () => {
    const res = await admin.get("/api/rules/STRUCTURING");
    expect(res.status).toBe(200);
    expect(res.body.fields).toContainEqual(
      expect.objectContaining({ key: "thresholdEur", kind: "number", unit: "EUR", minimum: 1000 }),
    );
    expect(res.body.fields).toContainEqual(
      expect.objectContaining({
        key: "channels",
        kind: "choices",
        options: ["cash", "transfer", "p2p"],
      }),
    );
    expect(res.body.versions.at(-1)).toMatchObject({ version: 1, changedByName: null });
    expect(res.body.defaultParams).toEqual(defaults);

    expect((await admin.get("/api/rules/NOPE")).status).toBe(404);
    expect((await admin.get("/api/rules/structuring")).status).toBe(404);
  });

  it("rejects invalid params per field, a short reason, a stale version and no change", async () => {
    const version = await currentVersion(t);
    const invalid = await admin
      .put("/api/rules/STRUCTURING/params")
      .send({ params: { ...defaults, minDeposits: 1 }, expectedVersion: version, reason: REASON });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details).toHaveProperty("minDeposits");

    const cents = await admin.put("/api/rules/STRUCTURING/params").send({
      params: { ...defaults, thresholdEur: 9999.5 },
      expectedVersion: version,
      reason: REASON,
    });
    expect(cents.status).toBe(400);
    expect(cents.body.error.details).toHaveProperty("thresholdEur");

    const short = await admin
      .put("/api/rules/STRUCTURING/params")
      .send({ params: { ...defaults, minDeposits: 2 }, expectedVersion: version, reason: "short" });
    expect(short.status).toBe(400);

    const stale = await admin.put("/api/rules/STRUCTURING/params").send({
      params: { ...defaults, minDeposits: 2 },
      expectedVersion: version + 5,
      reason: REASON,
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe("version_conflict");

    const [row] = await t.ctx.db.select().from(rules).where(eq(rules.code, "STRUCTURING"));
    const same = await admin
      .put("/api/rules/STRUCTURING/params")
      .send({ params: row?.params, expectedVersion: version, reason: REASON });
    expect(same.status).toBe(422);
    expect(await currentVersion(t)).toBe(version);
  });

  it("saves a new version with its history and an audit entry", async () => {
    const version = await currentVersion(t);
    const res = await admin
      .put("/api/rules/STRUCTURING/params")
      .send({ params: { ...defaults, minDeposits: 2 }, expectedVersion: version, reason: REASON });
    expect(res.status).toBe(200);
    expect(res.body.version).toBe(version + 1);
    expect(res.body.params.minDeposits).toBe(2);
    expect(res.body.versions[0]).toMatchObject({
      version: version + 1,
      reason: REASON,
      changedByName: expect.any(String),
    });

    const [audit] = await t.ctx.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "rule.params_changed"))
      .orderBy(desc(auditLog.id))
      .limit(1);
    expect(audit?.before).toMatchObject({ version });
    expect(audit?.after).toMatchObject({ version: version + 1, reason: REASON });
  });

  it("treats the same picks in another order as no change", async () => {
    const both = { ...defaults, channels: ["cash", "p2p"] };
    const saved = await admin
      .put("/api/rules/STRUCTURING/params")
      .send({ params: both, expectedVersion: await currentVersion(t), reason: REASON });
    expect(saved.status).toBe(200);
    const reordered = await admin.put("/api/rules/STRUCTURING/params").send({
      params: { ...both, channels: ["p2p", "cash"] },
      expectedVersion: saved.body.version,
      reason: REASON,
    });
    expect(reordered.status).toBe(422);
  });

  it("reports invalid stored params apart from the admin's input, and lets a save fix them", async () => {
    await t.ctx.db
      .update(rules)
      .set({ params: { ...defaults, minDeposits: 1 } })
      .where(eq(rules.code, "STRUCTURING"));
    const dryRun = await admin.post("/api/rules/STRUCTURING/dry-run").send({ params: defaults });
    expect(dryRun.status).toBe(409);
    expect(dryRun.body.error.code).toBe("stored_params_invalid");

    const fixed = await admin
      .put("/api/rules/STRUCTURING/params")
      .send({ params: defaults, expectedVersion: await currentVersion(t), reason: REASON });
    expect(fixed.status).toBe(200);
  });

  it("accepts only one of two edits made from the same version", async () => {
    const version = await currentVersion(t);
    const edit = (minDeposits: number) =>
      admin
        .put("/api/rules/STRUCTURING/params")
        .send({ params: { ...defaults, minDeposits }, expectedVersion: version, reason: REASON });
    const statuses = (await Promise.all([edit(4), edit(5)])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(await currentVersion(t)).toBe(version + 1);
  });

  it("dry runs without writing alerts or runs, and audits the figures", async () => {
    const [alertsBefore] = await t.ctx.db.select({ n: count() }).from(alerts);
    const [runsBefore] = await t.ctx.db.select({ n: count() }).from(ruleRuns);

    const res = await admin
      .post("/api/rules/STRUCTURING/dry-run")
      .send({ params: { ...defaults, minDeposits: 2 } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ code: "STRUCTURING" });
    expect(res.body.proposed).toHaveProperty("newAlerts");
    expect(res.body.current).toHaveProperty("precision");
    expect(JSON.stringify(res.body)).not.toMatch(/customerId|customer_id/);

    expect((await t.ctx.db.select({ n: count() }).from(alerts))[0]?.n).toBe(alertsBefore?.n);
    expect((await t.ctx.db.select({ n: count() }).from(ruleRuns))[0]?.n).toBe(runsBefore?.n);
    const [audit] = await t.ctx.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "rule.dry_run"))
      .orderBy(desc(auditLog.id))
      .limit(1);
    expect(audit?.after).toMatchObject({ params: { minDeposits: 2 } });

    const invalid = await admin
      .post("/api/rules/STRUCTURING/dry-run")
      .send({ params: { ...defaults, windowDays: 99 } });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details).toHaveProperty("windowDays");
  });

  it("refuses a dry run while another one holds the lock", async () => {
    const other = new pg.Client({ connectionString: inject("testDatabaseUrl") });
    await other.connect();
    try {
      await other.query("SELECT pg_advisory_lock(7364002)");
      const res = await admin.post("/api/rules/STRUCTURING/dry-run").send({ params: defaults });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("dry_run_in_progress");
    } finally {
      await other.end();
    }
  });

  it("returns stored-alert figures for every rule", async () => {
    const res = await admin.get("/api/rules/performance");
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(RULES.length);
    expect(res.body.data[0].figures).toHaveProperty("recall");
  });
});

describe("rule action limits", () => {
  let t: TestApp;

  beforeAll(() => {
    t = createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it("caps saves per account per minute", async () => {
    const admin = await signedInAgent(t.app, ROLE_EMAILS.admin);
    const statuses: number[] = [];
    for (let i = 0; i <= RULE_ACTIONS_PER_MINUTE; i += 1) {
      statuses.push((await admin.put("/api/rules/STRUCTURING/params").send({})).status);
    }
    expect(statuses.slice(0, RULE_ACTIONS_PER_MINUTE).every((s) => s === 400)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe("dry run figures", () => {
  let t: TestApp;
  let customers: number[];

  beforeAll(async () => {
    t = createTestApp();
    await ensureRules(t.ctx.db);
    customers = [];
    for (let i = 0; i < 3; i += 1) customers.push(await customerWithDeposits(t));
    const [own, other] = customers;
    await t.ctx.db.insert(syntheticLabels).values([
      { customerId: own!, typology: "structuring" },
      { customerId: other!, typology: "funnel" },
    ]);
  });

  afterAll(async () => {
    await t.ctx.db.delete(syntheticLabels).where(inArray(syntheticLabels.customerId, customers));
    await t.close();
  });

  it("splits flagged customers into own typology, other typology and unlabelled", async () => {
    const stored = structuring.parseParams(defaults);
    const stricter = structuring.parseParams({ ...defaults, minDeposits: 4 });
    const result = await dryRunRule(
      t.ctx.db,
      structuring,
      "structuring",
      stored,
      stricter,
      windowFor(...customers),
    );

    expect(result.current).toEqual({
      alerts: 3,
      customersFlagged: 3,
      truePositives: 1,
      otherTypology: 1,
      falsePositives: 1,
      labelled: 1,
      precision: 2 / 3,
      recall: 1,
      newAlerts: 3,
    });
    expect(result.proposed).toMatchObject({
      alerts: 0,
      customersFlagged: 0,
      precision: null,
      recall: 0,
      newAlerts: 0,
    });
  });

  it("counts no new alerts once a real run has stored them", async () => {
    await runRules(t.ctx.db, windowFor(...customers), null);
    const stored = structuring.parseParams(defaults);
    const result = await dryRunRule(
      t.ctx.db,
      structuring,
      "structuring",
      stored,
      stored,
      windowFor(...customers),
    );
    expect(result.current.newAlerts).toBe(0);
    expect(result.current.alerts).toBe(3);
  });
});
