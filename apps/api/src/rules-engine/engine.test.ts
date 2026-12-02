import { and, desc, eq, inArray } from "drizzle-orm";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { alerts, alertTransactions, auditLog, ruleRuns, rules } from "../db/schema.js";
import { addTransactions, makeCustomer, windowFor } from "../test/factory.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../test/test-app.js";
import { ensureRules, RunInProgressError, runRules } from "./engine.js";

describe("rules engine", () => {
  let t: TestApp;
  let customerId: number;

  beforeAll(async () => {
    t = createTestApp();
    await ensureRules(t.ctx.db);
    const fixture = await makeCustomer(t.ctx.db);
    customerId = fixture.customerId;
    await addTransactions(
      t.ctx.db,
      ["02", "03", "04"].map((day) => ({
        accountId: fixture.accountId,
        direction: "in" as const,
        amount: "9600.00",
        at: `2026-02-${day}T10:00:00Z`,
        channel: "cash" as const,
      })),
    );
  });

  afterAll(async () => {
    await t.close();
  });

  it("creates alerts with their transactions and records the run", async () => {
    const summary = await runRules(t.ctx.db, windowFor(customerId), null);
    expect(summary.alertsCreated).toBeGreaterThanOrEqual(1);

    const [structuring] = await t.ctx.db
      .select({ id: alerts.id, evidence: alerts.evidence, dedupeKey: alerts.dedupeKey })
      .from(alerts)
      .innerJoin(rules, eq(rules.id, alerts.ruleId))
      .where(and(eq(alerts.customerId, customerId), eq(rules.code, "STRUCTURING")));
    expect(structuring?.dedupeKey).toMatch(new RegExp(`^STRUCTURING:${customerId}:`));
    expect(structuring?.evidence).toMatchObject({ transactionCount: 3 });

    const linked = await t.ctx.db
      .select()
      .from(alertTransactions)
      .where(eq(alertTransactions.alertId, structuring?.id ?? 0));
    expect(linked).toHaveLength(3);

    const [run] = await t.ctx.db.select().from(ruleRuns).where(eq(ruleRuns.id, summary.runId));
    expect(run).toMatchObject({ status: "completed", alertsCreated: summary.alertsCreated });
    const [audit] = await t.ctx.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, "rule_run.completed"),
          eq(auditLog.entityId, String(summary.runId)),
        ),
      );
    expect(audit).toBeDefined();
  });

  it("creates no duplicates when run again over the same data", async () => {
    const again = await runRules(t.ctx.db, windowFor(customerId), null);
    expect(again.alertsCreated).toBe(0);
    expect(again.rules.find((r) => r.code === "STRUCTURING")).toMatchObject({
      hits: 1,
      created: 0,
    });
  });

  it("does not duplicate an alert when a later window overlaps the activity", async () => {
    const overlapping = {
      from: new Date("2026-01-15T00:00:00Z"),
      to: new Date("2026-04-01T00:00:00Z"),
      customerIds: [customerId],
    };
    const result = await runRules(t.ctx.db, overlapping, null);
    expect(result.rules.find((r) => r.code === "STRUCTURING")).toMatchObject({
      hits: 1,
      created: 0,
    });
  });

  it("marks the run as failed when stored params are invalid", async () => {
    await ensureRules(t.ctx.db);
    const [rule] = await t.ctx.db.select().from(rules).where(eq(rules.code, "FUNNEL"));
    await t.ctx.db
      .update(rules)
      .set({ params: { windowDays: "not a number" } })
      .where(eq(rules.code, "FUNNEL"));
    try {
      await expect(runRules(t.ctx.db, windowFor(customerId), null)).rejects.toThrow();
      const [latest] = await t.ctx.db.select().from(ruleRuns).orderBy(desc(ruleRuns.id)).limit(1);
      expect(latest?.status).toBe("failed");
      expect(latest?.error).toBeTruthy();
      const [audit] = await t.ctx.db
        .select()
        .from(auditLog)
        .where(
          and(eq(auditLog.action, "rule_run.failed"), eq(auditLog.entityId, String(latest?.id))),
        );
      expect(audit).toBeDefined();
    } finally {
      await t.ctx.db.update(rules).set({ params: rule?.params }).where(eq(rules.code, "FUNNEL"));
    }
  });

  it("refuses to start while another run holds the lock", async () => {
    const other = new pg.Client({ connectionString: inject("testDatabaseUrl") });
    await other.connect();
    const runsBefore = await t.ctx.db.select({ id: ruleRuns.id }).from(ruleRuns);
    try {
      await other.query("SELECT pg_advisory_lock(7364001)");
      await expect(runRules(t.ctx.db, windowFor(customerId), null)).rejects.toBeInstanceOf(
        RunInProgressError,
      );
      const runsAfter = await t.ctx.db.select({ id: ruleRuns.id }).from(ruleRuns);
      expect(runsAfter).toHaveLength(runsBefore.length);
    } finally {
      await other.query("SELECT pg_advisory_unlock(7364001)");
      await other.end();
    }
  });

  describe("/api/rules", () => {
    it("lists the seven rules for any signed-in role", async () => {
      const agent = await signedInAgent(t.app, ROLE_EMAILS.analyst);
      const res = await agent.get("/api/rules");
      expect(res.status).toBe(200);
      expect(res.body.data.map((r: { code: string }) => r.code)).toEqual([
        "STRUCTURING",
        "PASS_THROUGH",
        "FUNNEL",
        "HIGH_RISK_JURISDICTION",
        "PROFILE_DEVIATION",
        "SHELL_COMPANY",
        "P2P_CRYPTO",
      ]);
    });

    it("only lets admins start a run", async () => {
      const analyst = await signedInAgent(t.app, ROLE_EMAILS.analyst);
      expect((await analyst.post("/api/rules/runs").send({})).status).toBe(403);
      expect((await request(t.app).post("/api/rules/runs").send({})).status).toBe(401);
    });

    it("starts a run for an admin and records who triggered it", async () => {
      const admin = await signedInAgent(t.app, ROLE_EMAILS.admin);
      const res = await admin
        .post("/api/rules/runs")
        .send({ from: "2026-02-01T00:00:00Z", to: "2026-03-01T00:00:00Z" });
      expect(res.status).toBe(201);
      expect(res.body.rules).toHaveLength(7);

      const runs = await admin.get("/api/rules/runs");
      expect(runs.status).toBe(200);
      expect(runs.body.data[0]).toMatchObject({ id: res.body.runId, status: "completed" });
      expect(runs.body.data[0].triggeredById).toEqual(expect.any(Number));
    });

    it("validates the run window", async () => {
      const admin = await signedInAgent(t.app, ROLE_EMAILS.admin);
      const onlyFrom = await admin.post("/api/rules/runs").send({ from: "2026-02-01T00:00:00Z" });
      expect(onlyFrom.status).toBe(400);
      const reversed = await admin
        .post("/api/rules/runs")
        .send({ from: "2026-03-01T00:00:00Z", to: "2026-02-01T00:00:00Z" });
      expect(reversed.status).toBe(400);
    });
  });

  it("keeps alert ids for this customer unchanged across runs", async () => {
    const before = await t.ctx.db
      .select({ id: alerts.id })
      .from(alerts)
      .where(inArray(alerts.customerId, [customerId]));
    await runRules(t.ctx.db, windowFor(customerId), null);
    const after = await t.ctx.db
      .select({ id: alerts.id })
      .from(alerts)
      .where(inArray(alerts.customerId, [customerId]));
    expect(after).toEqual(before);
  });
});
