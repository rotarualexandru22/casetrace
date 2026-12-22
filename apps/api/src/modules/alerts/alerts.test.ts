import { and, asc, eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  alerts,
  alertTransactions,
  auditLog,
  cases,
  ruleRuns,
  rules,
  users,
} from "../../db/schema.js";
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

  it("lists the lowest score first when asked", async () => {
    const res = await agent.get(`/api/alerts?customerId=${customerId}&order=asc`);
    expect(res.status).toBe(200);
    expect(res.body.data.map((a: { id: number }) => a.id)).toEqual([lowId, highId]);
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
    const res = await agent.get("/api/alerts?minScore=101&status=maybe&sort=random&order=up");
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details)).toEqual(
      expect.arrayContaining(["minScore", "status", "sort", "order"]),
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

    // A fresh open alert like the high one, for a customer of its own unless one is given.
    async function newAlert(owner?: number): Promise<{ id: number; customerId: number }> {
      const [source] = await t.ctx.db.select().from(alerts).where(eq(alerts.id, highId));
      const target = owner ?? (await makeCustomer(t.ctx.db)).customerId;
      const { id: _id, ...copy } = source!;
      const [added] = await t.ctx.db
        .insert(alerts)
        .values({
          ...copy,
          status: "open",
          assigneeId: null,
          customerId: target,
          dedupeKey: `TEST:${target}:${Math.random().toString(36).slice(2)}`,
        })
        .returning({ id: alerts.id });
      return { id: added!.id, customerId: target };
    }
    const userId = async (email: string) =>
      (await t.ctx.db.select().from(users).where(eq(users.email, email)))[0]!.id;

    beforeAll(async () => {
      analyst = await signedInAgent(t.app, ROLE_EMAILS.analyst);
      other = await signedInAgent(t.app, ROLE_EMAILS.analyst2);
    });

    it("is limited to analysts", async () => {
      expect((await request(t.app).post(`/api/alerts/${highId}/assign`)).status).toBe(401);
      expect((await agent.post(`/api/alerts/${highId}/assign`)).status).toBe(403);
      expect((await agent.post(`/api/alerts/${highId}/open-case`)).status).toBe(403);
      const admin = await signedInAgent(t.app, ROLE_EMAILS.admin);
      expect((await admin.post(`/api/alerts/${highId}/close`).send(closure)).status).toBe(403);
    });

    it("opens a case named after the alert when assigning it, and audits each step", async () => {
      const res = await analyst.post(`/api/alerts/${highId}/assign`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: "escalated", assigneeName: "Ana Analyst" });
      const caseId = res.body.caseId as number;
      expect(caseId).toBeGreaterThan(0);

      const opened = await analyst.get(`/api/cases/${caseId}`);
      expect(opened.body).toMatchObject({
        originAlertId: highId,
        status: "open",
        priority: "high",
        assigneeName: "Ana Analyst",
        alertCount: 1,
      });
      // An alert already in a case cannot be taken again, by anyone.
      expect((await other.post(`/api/alerts/${highId}/assign`)).body.error.code).toBe(
        "alert_closed",
      );

      const entries = await t.ctx.db
        .select({ action: auditLog.action })
        .from(auditLog)
        .where(and(eq(auditLog.entityType, "alert"), eq(auditLog.entityId, String(highId))))
        .orderBy(asc(auditLog.id));
      expect(entries.map((e) => e.action)).toEqual(["alert.assigned", "alert.escalated"]);
      const created = await t.ctx.db
        .select({ action: auditLog.action })
        .from(auditLog)
        .where(and(eq(auditLog.entityType, "case"), eq(auditLog.entityId, String(caseId))));
      expect(created.map((e) => e.action)).toEqual(["case.created"]);
    });

    it("adds a second alert of the same customer to the analyst's open case", async () => {
      const first = await newAlert();
      const second = await newAlert(first.customerId);
      const a = await analyst.post(`/api/alerts/${first.id}/assign`);
      const b = await analyst.post(`/api/alerts/${second.id}/assign`);
      expect(b.body.caseId).toBe(a.body.caseId);
      const opened = await analyst.get(`/api/cases/${a.body.caseId}`);
      expect(opened.body).toMatchObject({ originAlertId: first.id, alertCount: 2 });
    });

    it("refuses when the customer's open case belongs to another analyst", async () => {
      const first = await newAlert();
      const second = await newAlert(first.customerId);
      expect((await other.post(`/api/alerts/${first.id}/assign`)).status).toBe(200);

      const refused = await analyst.post(`/api/alerts/${second.id}/assign`);
      expect(refused.status).toBe(409);
      expect(refused.body.error.code).toBe("customer_case_owned");
      expect(refused.body.error.message).toContain("owned by Ben Analyst");
      // The whole change rolled back: the alert is still unreviewed and unassigned.
      const after = await analyst.get(`/api/alerts/${second.id}`);
      expect(after.body).toMatchObject({ status: "open", assigneeId: null });
    });

    it("ends two simultaneous assigns of one customer's alerts in one case", async () => {
      const first = await newAlert();
      const second = await newAlert(first.customerId);
      const results = await Promise.all(
        [first.id, second.id].map((id) => analyst.post(`/api/alerts/${id}/assign`)),
      );
      expect(results.map((res) => res.status)).toEqual([200, 200]);
      expect(results[0]!.body.caseId).toBe(results[1]!.body.caseId);
    });

    it("lets only one of two analysts take the same alert", async () => {
      const { id } = await newAlert();
      const claims = await Promise.all(
        [analyst, other].map((who) => who.post(`/api/alerts/${id}/assign`)),
      );
      expect(claims.map((res) => res.status).sort()).toEqual([200, 409]);
    });

    it("opens a case for an alert its owner already reviews", async () => {
      const { id } = await newAlert();
      const ana = await userId(ROLE_EMAILS.analyst);
      await t.ctx.db
        .update(alerts)
        .set({ status: "in_review", assigneeId: ana })
        .where(eq(alerts.id, id));

      const refused = await other.post(`/api/alerts/${id}/open-case`);
      expect(refused.body.error.code).toBe("not_alert_owner");
      const res = await analyst.post(`/api/alerts/${id}/open-case`);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("escalated");
      expect((await analyst.get(`/api/cases/${res.body.caseId}`)).body.originAlertId).toBe(id);
    });

    it("raises a joined case's priority and due date for a stronger alert, and audits it", async () => {
      const weak = await newAlert();
      await t.ctx.db.update(alerts).set({ score: 40 }).where(eq(alerts.id, weak.id));
      const strong = await newAlert(weak.customerId);
      const caseId = (await analyst.post(`/api/alerts/${weak.id}/assign`)).body.caseId as number;
      const before = (await analyst.get(`/api/cases/${caseId}`)).body;
      expect(before.priority).toBe("low");

      await analyst.post(`/api/alerts/${strong.id}/assign`);
      const after = (await analyst.get(`/api/cases/${caseId}`)).body;
      expect(after).toMatchObject({ priority: "high", alertCount: 2 });
      expect(new Date(after.slaDueAt).getTime()).toBeLessThan(new Date(before.slaDueAt).getTime());
      const entries = await t.ctx.db
        .select({ action: auditLog.action })
        .from(auditLog)
        .where(and(eq(auditLog.entityType, "case"), eq(auditLog.entityId, String(caseId))))
        .orderBy(asc(auditLog.id));
      expect(entries.map((e) => e.action)).toEqual(["case.created", "case.alerts_added"]);
    });

    it("refuses to add an alert to a case that is with QA, by assign or by open-case", async () => {
      const first = await newAlert();
      const second = await newAlert(first.customerId);
      const third = await newAlert(first.customerId);
      const caseId = (await analyst.post(`/api/alerts/${first.id}/assign`)).body.caseId as number;
      await t.ctx.db.update(cases).set({ status: "pending_qa" }).where(eq(cases.id, caseId));
      const ana = await userId(ROLE_EMAILS.analyst);
      await t.ctx.db
        .update(alerts)
        .set({ status: "in_review", assigneeId: ana })
        .where(eq(alerts.id, third.id));

      for (const [id, path] of [
        [second.id, "assign"],
        [third.id, "open-case"],
      ] as const) {
        const refused = await analyst.post(`/api/alerts/${id}/${path}`);
        expect(refused.status).toBe(409);
        expect(refused.body.error.code).toBe("case_with_qa");
      }
      expect((await analyst.get(`/api/alerts/${second.id}`)).body).toMatchObject({
        status: "open",
        assigneeId: null,
      });
      expect((await analyst.get(`/api/alerts/${third.id}`)).body.status).toBe("in_review");
      expect((await analyst.get(`/api/cases/${caseId}`)).body.alertCount).toBe(1);
      // Leave the shared test database with no case waiting for QA.
      await t.ctx.db.update(cases).set({ status: "in_progress" }).where(eq(cases.id, caseId));
    });

    it("refuses open-case when the customer's open case belongs to another analyst", async () => {
      const first = await newAlert();
      const second = await newAlert(first.customerId);
      expect((await other.post(`/api/alerts/${first.id}/assign`)).status).toBe(200);
      const ana = await userId(ROLE_EMAILS.analyst);
      await t.ctx.db
        .update(alerts)
        .set({ status: "in_review", assigneeId: ana })
        .where(eq(alerts.id, second.id));

      const refused = await analyst.post(`/api/alerts/${second.id}/open-case`);
      expect(refused.status).toBe(409);
      expect(refused.body.error.code).toBe("customer_case_owned");
      expect((await analyst.get(`/api/alerts/${second.id}`)).body.status).toBe("in_review");
    });

    it("clears an unassigned alert straight away, and an owned one only by its owner", async () => {
      const loose = await newAlert();
      const cleared = await analyst.post(`/api/alerts/${loose.id}/close`).send(closure);
      expect(cleared.status).toBe(200);
      expect(cleared.body.status).toBe("closed_false_positive");
      expect(cleared.body.closure).toMatchObject({ ...closure, closedByName: "Ana Analyst" });

      const owned = await newAlert();
      const ana = await userId(ROLE_EMAILS.analyst);
      await t.ctx.db
        .update(alerts)
        .set({ status: "in_review", assigneeId: ana })
        .where(eq(alerts.id, owned.id));
      const refused = await other.post(`/api/alerts/${owned.id}/close`).send(closure);
      expect(refused.body.error.code).toBe("not_alert_owner");
      expect((await analyst.post(`/api/alerts/${owned.id}/release`)).body).toMatchObject({
        status: "open",
        assigneeId: null,
      });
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
  });
});
