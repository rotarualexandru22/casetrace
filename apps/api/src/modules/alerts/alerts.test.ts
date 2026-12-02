import { and, asc, eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { alerts, alertTransactions, auditLog, ruleRuns, rules } from "../../db/schema.js";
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

  it("accepts rule codes containing digits", async () => {
    expect((await agent.get("/api/alerts?ruleCode=P2P_CRYPTO")).status).toBe(200);
  });

  it("filters by overlapping activity period", async () => {
    const base = `/api/alerts?customerId=${customerId}`;
    const overlapping = await agent.get(`${base}&periodFrom=2026-09-02T00:00:00Z`);
    expect(overlapping.body.total).toBe(2);
    const after = await agent.get(`${base}&periodFrom=2026-09-03T00:00:00Z`);
    expect(after.body.total).toBe(0);
    const before = await agent.get(`${base}&periodTo=2026-09-01T00:00:00Z`);
    expect(before.body.total).toBe(0);
    const reversed = await agent.get(
      `${base}&periodFrom=2026-09-03T00:00:00Z&periodTo=2026-09-01T00:00:00Z`,
    );
    expect(reversed.status).toBe(400);
  });

  describe("triage", () => {
    let analyst: typeof agent;
    let other: typeof agent;
    const closure = { reason: "documented_activity", note: "Salary run matches the payroll file." };

    beforeAll(async () => {
      analyst = await signedInAgent(t.app, ROLE_EMAILS.analyst);
      other = await signedInAgent(t.app, ROLE_EMAILS.analyst2);
    });

    it("is limited to analysts", async () => {
      expect((await request(t.app).post(`/api/alerts/${highId}/assign`)).status).toBe(401);
      expect((await agent.post(`/api/alerts/${highId}/assign`)).status).toBe(403);
      const admin = await signedInAgent(t.app, ROLE_EMAILS.admin);
      expect((await admin.post(`/api/alerts/${highId}/close`).send(closure)).status).toBe(403);
    });

    it("refuses to close an alert nobody owns", async () => {
      const res = await analyst.post(`/api/alerts/${highId}/close`).send(closure);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("not_alert_owner");
    });

    it("assigns an alert once and names the owner to others", async () => {
      const first = await analyst.post(`/api/alerts/${highId}/assign`);
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ status: "in_review", assigneeName: "Ana Analyst" });
      expect((await analyst.post(`/api/alerts/${highId}/assign`)).status).toBe(200);

      const taken = await other.post(`/api/alerts/${highId}/assign`);
      expect(taken.status).toBe(409);
      expect(taken.body.error.code).toBe("alert_taken");
      expect(taken.body.error.message).toContain("Ana Analyst");
      expect((await other.post(`/api/alerts/${highId}/release`)).status).toBe(409);

      const mine = await analyst.get(`/api/alerts?customerId=${customerId}&assignee=me`);
      expect(mine.body.data.map((a: { id: number }) => a.id)).toEqual([highId]);
      const free = await analyst.get(`/api/alerts?customerId=${customerId}&assignee=none`);
      expect(free.body.data.map((a: { id: number }) => a.id)).toEqual([lowId]);
    });

    it("releases an alert back to the queue", async () => {
      const res = await analyst.post(`/api/alerts/${highId}/release`);
      expect(res.body).toMatchObject({ status: "open", assigneeId: null, assigneeName: null });
    });

    it("lets one of two simultaneous claims win and keeps the other out", async () => {
      const [source] = await t.ctx.db.select().from(alerts).where(eq(alerts.id, highId));
      const { customerId: contested } = await makeCustomer(t.ctx.db);
      const { id: _id, ...copy } = source!;
      const [added] = await t.ctx.db
        .insert(alerts)
        .values({ ...copy, customerId: contested, dedupeKey: `TEST:${contested}:race` })
        .returning({ id: alerts.id });
      const raceId = added!.id;

      const claims = await Promise.all(
        [analyst, other].map((who) => who.post(`/api/alerts/${raceId}/assign`)),
      );
      expect(claims.map((res) => res.status).sort()).toEqual([200, 409]);
      const [winner, loser] = claims[0]!.status === 200 ? [analyst, other] : [other, analyst];

      const refused = await loser.post(`/api/alerts/${raceId}/close`).send(closure);
      expect(refused.status).toBe(409);
      expect(refused.body.error.code).toBe("not_alert_owner");
      expect((await winner.post(`/api/alerts/${raceId}/release`)).status).toBe(200);
    });

    it("requires a known reason and a real note", async () => {
      const res = await analyst
        .post(`/api/alerts/${highId}/close`)
        .send({ reason: "because", note: "   short   " });
      expect(res.status).toBe(400);
      expect(Object.keys(res.body.error.details)).toEqual(
        expect.arrayContaining(["reason", "note"]),
      );
    });

    it("closes an owned alert, keeps the reason and audits every step", async () => {
      await analyst.post(`/api/alerts/${highId}/assign`);
      const res = await analyst.post(`/api/alerts/${highId}/close`).send(closure);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("closed_false_positive");
      expect(res.body.closure).toMatchObject({ ...closure, closedByName: "Ana Analyst" });

      const again = await analyst.post(`/api/alerts/${highId}/assign`);
      expect(again.body.error.code).toBe("alert_closed");

      const entries = await t.ctx.db
        .select({ action: auditLog.action })
        .from(auditLog)
        .where(and(eq(auditLog.entityType, "alert"), eq(auditLog.entityId, String(highId))))
        .orderBy(asc(auditLog.id));
      expect(entries.map((e) => e.action)).toEqual([
        "alert.assigned",
        "alert.released",
        "alert.assigned",
        "alert.closed_false_positive",
      ]);
    });
  });
});
