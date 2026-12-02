import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { alerts, alertTransactions, ruleRuns, rules } from "../../db/schema.js";
import { ensureRules } from "../../rules-engine/engine.js";
import { addTransactions, makeCustomer } from "../../test/factory.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";

// Alerts are inserted directly here, so these API tests do not depend on rule logic.
describe("/api/alerts", () => {
  let t: TestApp;
  let agent: Awaited<ReturnType<typeof signedInAgent>>;
  let customerId: number;
  let highId: number;
  let lowId: number;

  beforeAll(async () => {
    t = createTestApp();
    agent = await signedInAgent(t.app, ROLE_EMAILS.qa);
    await ensureRules(t.ctx.db);

    const fixture = await makeCustomer(t.ctx.db);
    customerId = fixture.customerId;
    const txIds = await addTransactions(t.ctx.db, [
      {
        accountId: fixture.accountId,
        direction: "in",
        amount: "9700.00",
        at: "2026-09-01T10:00:00Z",
        channel: "cash",
      },
      {
        accountId: fixture.accountId,
        direction: "in",
        amount: "9800.00",
        at: "2026-09-02T10:00:00Z",
        channel: "cash",
      },
    ]);
    const [rule] = await t.ctx.db.select().from(rules).where(eq(rules.code, "STRUCTURING"));
    const [run] = await t.ctx.db
      .insert(ruleRuns)
      .values({
        windowStart: new Date("2026-09-01"),
        windowEnd: new Date("2026-10-01"),
        status: "completed",
      })
      .returning({ id: ruleRuns.id });
    const base = {
      ruleId: rule?.id ?? 0,
      ruleVersion: 1,
      runId: run?.id ?? 0,
      customerId,
      periodStart: new Date("2026-09-01T10:00:00Z"),
      periodEnd: new Date("2026-09-02T10:00:00Z"),
    };
    const inserted = await t.ctx.db
      .insert(alerts)
      .values([
        {
          ...base,
          score: 97,
          dedupeKey: `TEST:${customerId}:high`,
          evidence: {
            summary: "High alert",
            metrics: { deposits: 2 },
            params: {},
            transactionCount: 2,
          },
        },
        {
          ...base,
          score: 12,
          status: "closed_false_positive",
          dedupeKey: `TEST:${customerId}:low`,
          evidence: { summary: "Low alert", metrics: {}, params: {}, transactionCount: 0 },
        },
      ])
      .returning({ id: alerts.id });
    highId = inserted[0]?.id ?? 0;
    lowId = inserted[1]?.id ?? 0;
    await t.ctx.db
      .insert(alertTransactions)
      .values(txIds.map((transactionId) => ({ alertId: highId, transactionId })));
  });

  afterAll(async () => {
    await t.close();
  });

  it("requires authentication", async () => {
    expect((await request(t.app).get("/api/alerts")).status).toBe(401);
  });

  it("lists a customer's alerts, highest score first", async () => {
    const res = await agent.get(`/api/alerts?customerId=${customerId}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.data.map((a: { id: number }) => a.id)).toEqual([highId, lowId]);
    expect(res.body.data[0]).toMatchObject({
      score: 97,
      status: "open",
      summary: "High alert",
      rule: { code: "STRUCTURING", typology: "structuring" },
      customer: { id: customerId },
    });
  });

  it("filters by status, minimum score and rule", async () => {
    const open = await agent.get(`/api/alerts?customerId=${customerId}&status=open`);
    expect(open.body.data.map((a: { id: number }) => a.id)).toEqual([highId]);
    const strong = await agent.get(`/api/alerts?customerId=${customerId}&minScore=50`);
    expect(strong.body.total).toBe(1);
    const other = await agent.get(`/api/alerts?customerId=${customerId}&ruleCode=FUNNEL`);
    expect(other.body.total).toBe(0);
  });

  it("rejects invalid filters", async () => {
    const res = await agent.get("/api/alerts?minScore=101&status=maybe&sort=random");
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details)).toEqual(
      expect.arrayContaining(["minScore", "status", "sort"]),
    );
  });

  it("returns the evidence and the flagged transactions", async () => {
    const res = await agent.get(`/api/alerts/${highId}`);
    expect(res.status).toBe(200);
    expect(res.body.evidence).toMatchObject({ summary: "High alert", transactionCount: 2 });
    expect(res.body.transactions.map((tx: { amount: string }) => tx.amount)).toEqual([
      "9700.00",
      "9800.00",
    ]);
    expect(res.body.ruleVersion).toBe(1);
  });

  it("returns 404 for an unknown alert", async () => {
    expect((await agent.get("/api/alerts/999999")).status).toBe(404);
  });
});
