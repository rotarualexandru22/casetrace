import {
  CASE_AGE_BANDS,
  dashboardPulseSchema,
  dashboardSchema,
  QA_CHECKS,
  type Dashboard,
  type DashboardPulse,
} from "@casetrace/shared";
import { count, eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { alerts, cases, users } from "../../db/schema.js";
import { alertFactory, claim, openCase, submitCase, type Agent } from "../../test/alert-flow.js";
import { makeCustomer } from "../../test/factory.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";
import { getDashboard } from "./dashboard-service.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const checklist = (failed?: string) =>
  Object.fromEntries(QA_CHECKS.map((check) => [check, check === failed ? "fail" : "pass"]));

const rule = (d: Dashboard, code: string) => d.alertsByRule.find((row) => row.code === code)!;
const band = (d: Dashboard, name: string) => d.caseAgeing.find((row) => row.band === name)!;
const sla = (d: Dashboard, priority: string) => d.sla.find((row) => row.priority === priority)!;
const closeReason = (d: Dashboard, reason: string) =>
  d.dispositions.alertCloseReasons.find((row) => row.reason === reason)!.count;
const returnReason = (d: Dashboard, reason: string) =>
  d.dispositions.qaReturnReasons.find((row) => row.reason === reason)!.count;

describe("/api/dashboard", () => {
  let t: TestApp;
  let analyst: Agent;
  let qa: Agent;
  let admin: Agent;
  let analystId: number;
  let makeAlerts: Awaited<ReturnType<typeof alertFactory>>;

  beforeAll(async () => {
    t = createTestApp();
    [analyst, qa, admin] = (await Promise.all(
      [ROLE_EMAILS.analyst, ROLE_EMAILS.qa, ROLE_EMAILS.admin].map((email) =>
        signedInAgent(t.app, email),
      ),
    )) as [Agent, Agent, Agent];
    makeAlerts = await alertFactory(t.ctx.db, "DASHBOARD");
    const [user] = await t.ctx.db.select().from(users).where(eq(users.email, ROLE_EMAILS.analyst));
    analystId = user!.id;
  });

  afterAll(async () => {
    await t.close();
  });

  const read = async (who: Agent = admin) => {
    const res = await who.get("/api/dashboard");
    expect(res.status).toBe(200);
    return dashboardSchema.parse(res.body);
  };

  it("requires a session and serves every role the same complete schedules", async () => {
    expect((await request(t.app).get("/api/dashboard")).status).toBe(401);

    for (const who of [analyst, qa, admin]) {
      const d = await read(who);
      expect(d.alertsByRule.map((row) => row.code)).toContain("STRUCTURING");
      expect(d.caseAgeing.map((row) => row.band)).toEqual([...CASE_AGE_BANDS]);
      expect(d.sla.map((row) => row.priority)).toEqual(["high", "medium", "low"]);
      expect(d.dispositions.alertCloseReasons).toHaveLength(5);
      expect(d.dispositions.qaReturnReasons).toHaveLength(5);
    }
  });

  it("never exposes labels", async () => {
    const res = await admin.get("/api/dashboard");
    expect(JSON.stringify(res.body)).not.toMatch(/label|truePositive|precision|recall/i);
  });

  it("counts alerts per rule by status and the false positive share of decided alerts", async () => {
    const before = await read();
    const { ids } = await makeAlerts(40, 40, 40);
    await t.ctx.db
      .update(alerts)
      .set({
        status: "closed_false_positive",
        closedReason: "duplicate",
        closedNote: "Same activity as an earlier alert.",
        closedById: analystId,
        closedAt: new Date(),
      })
      .where(eq(alerts.id, ids[0]!));
    await t.ctx.db.update(alerts).set({ status: "escalated" }).where(eq(alerts.id, ids[1]!));
    const after = await read();

    const was = rule(before, "STRUCTURING");
    const now = rule(after, "STRUCTURING");
    expect(now.total - was.total).toBe(3);
    expect(now.open - was.open).toBe(1);
    expect(now.clearedFalsePositive - was.clearedFalsePositive).toBe(1);
    expect(now.escalated - was.escalated).toBe(1);
    expect(now.falsePositiveShare).toBeCloseTo(
      now.clearedFalsePositive / (now.clearedFalsePositive + now.escalated),
    );
    expect(closeReason(after, "duplicate") - closeReason(before, "duplicate")).toBe(1);
  });

  it("places open cases in age bands by whole days since opening", async () => {
    const openedAt = new Date("2026-01-01T12:00:00Z");
    const at = (days: number) => new Date(openedAt.getTime() + days * DAY_MS);
    // The last moment inside each band and the first of the next.
    const moments = [
      ["0_5", at(5.9)],
      ["6_10", at(6)],
      ["6_10", at(10.9)],
      ["11_20", at(11)],
      ["11_20", at(20.9)],
      ["21_30", at(21)],
      ["21_30", at(30.9)],
      ["over_30", at(31)],
    ] as const;
    const before = await Promise.all(moments.map(([, now]) => getDashboard(t.ctx, now)));

    const { customerId } = await makeCustomer(t.ctx.db);
    const [fixture] = await t.ctx.db
      .insert(cases)
      .values({ customerId, priority: "low", assigneeId: analystId, openedAt, slaDueAt: at(30) })
      .returning({ id: cases.id });

    try {
      for (const [i, [name, now]] of moments.entries()) {
        const after = await getDashboard(t.ctx, now);
        const label = `${name} at ${now.toISOString()}`;
        expect(band(after, name).low - band(before[i]!, name).low, label).toBe(1);
        expect(band(after, name).total - band(before[i]!, name).total, label).toBe(1);
      }
    } finally {
      // Later test files share the database; an extra open, past-due case would skew their counts.
      await t.ctx.db.delete(cases).where(eq(cases.id, fixture!.id));
    }
  });

  it("counts a case approved before its due date as closed on time", async () => {
    const before = await read();
    const { ids, customerId } = await makeAlerts(70);
    await claim(t.ctx.db, analyst, ...ids);
    const caseId = (await openCase(analyst, customerId, ids)).id;
    expect((await analyst.post(`/api/cases/${caseId}/start`)).status).toBe(200);
    await t.ctx.db.update(cases).set({ priority: "medium" }).where(eq(cases.id, caseId));
    await submitCase(analyst, caseId);
    const { submissions } = (await qa.get(`/api/cases/${caseId}/submissions`)).body;
    const res = await qa
      .post(`/api/cases/${caseId}/review`)
      .send({ submissionId: submissions[0].id, checklist: checklist(), result: "approved" });
    expect(res.status, JSON.stringify(res.body)).toBe(200);

    const after = await read();
    expect(sla(after, "medium").closed - sla(before, "medium").closed).toBe(1);
    expect(sla(after, "medium").closedLate - sla(before, "medium").closedLate).toBe(0);
  });

  it("tracks a late case from past due, through a QA return, to closed late", async () => {
    const before = await read();
    const { ids, customerId } = await makeAlerts(85);
    await claim(t.ctx.db, analyst, ...ids);
    const caseId = (await openCase(analyst, customerId, ids)).id;
    expect((await analyst.post(`/api/cases/${caseId}/start`)).status).toBe(200);
    // Opened 40 days ago and due 10 days ago.
    await t.ctx.db
      .update(cases)
      .set({
        priority: "high",
        openedAt: new Date(Date.now() - 40 * DAY_MS),
        slaDueAt: new Date(Date.now() - 10 * DAY_MS),
      })
      .where(eq(cases.id, caseId));

    const open = await read(analyst);
    expect(sla(open, "high").openPastDue - sla(before, "high").openPastDue).toBe(1);
    expect(band(open, "over_30").high - band(before, "over_30").high).toBe(1);

    const review = async (body: object) => {
      const { submissions } = (await qa.get(`/api/cases/${caseId}/submissions`)).body;
      const res = await qa
        .post(`/api/cases/${caseId}/review`)
        .send({ submissionId: submissions[0].id, ...body });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
    };
    await submitCase(analyst, caseId);
    await review({
      checklist: checklist("text_clear"),
      result: "returned",
      reasons: ["analysis_insufficient", "narrative_unclear"],
      comment: "Explain the cash source and tighten the narrative.",
    });
    await submitCase(analyst, caseId);
    await review({ checklist: checklist(), result: "approved" });

    const after = await read(qa);
    const diff = (pick: (d: Dashboard) => number) => pick(after) - pick(before);
    expect(diff((d) => sla(d, "high").openPastDue)).toBe(0);
    expect(diff((d) => sla(d, "high").closed)).toBe(1);
    expect(diff((d) => sla(d, "high").closedLate)).toBe(1);
    expect(diff((d) => d.dispositions.caseOutcomes.closedReviewed)).toBe(1);
    expect(diff((d) => d.dispositions.qaReviews.returned)).toBe(1);
    expect(diff((d) => d.dispositions.qaReviews.approved)).toBe(1);
    expect(diff((d) => returnReason(d, "analysis_insufficient"))).toBe(1);
    expect(diff((d) => returnReason(d, "narrative_unclear"))).toBe(1);
    expect(diff((d) => returnReason(d, "rfi_needed"))).toBe(0);
  });
  describe("pulse", () => {
    const pulse = async (who: Agent = admin) => {
      const res = await who.get("/api/dashboard/pulse");
      expect(res.status).toBe(200);
      return dashboardPulseSchema.parse(res.body);
    };
    const month = (p: DashboardPulse, key: string) =>
      p.flaggedByMonth.find((row) => row.month === key)?.alerts ?? 0;

    it("requires a session and lists every month between the first and last flagged activity", async () => {
      expect((await request(t.app).get("/api/dashboard/pulse")).status).toBe(401);
      for (const who of [analyst, qa, admin]) await pulse(who);

      const p = await pulse();
      const [stored] = await t.ctx.db.select({ total: count() }).from(alerts);
      expect(p.flaggedByMonth.reduce((sum, row) => sum + row.alerts, 0)).toBe(stored!.total);
      // Consecutive months, oldest first, with empty months kept as zero.
      for (const [index, row] of p.flaggedByMonth.entries()) {
        if (index === 0) continue;
        const previous = new Date(`${p.flaggedByMonth[index - 1]!.month}-01T00:00:00Z`);
        previous.setUTCMonth(previous.getUTCMonth() + 1);
        expect(row.month).toBe(previous.toISOString().slice(0, 7));
      }
    });

    it("moves records along the stations and lists the newest workflow actions first", async () => {
      const before = await pulse(analyst);
      const { ids } = await makeAlerts(60, 60);
      // Assigning an alert opens its case, so it moves from the Alert station to the Case station.
      expect((await analyst.post(`/api/alerts/${ids[0]}/assign`)).status).toBe(200);
      const after = await pulse(analyst);

      const diff = (pick: (p: DashboardPulse) => number) => pick(after) - pick(before);
      expect(diff((p) => p.stations.alertsUnreviewed)).toBe(1);
      expect(diff((p) => p.stations.alertsInReview)).toBe(0);
      expect(diff((p) => p.stations.casesInvestigating)).toBe(1);
      expect(diff((p) => month(p, "2026-09"))).toBe(2);

      const [me] = await t.ctx.db.select().from(users).where(eq(users.id, analystId));
      const newest = after.activity.slice(0, 3);
      expect(newest.map((event) => event.action).sort()).toEqual(
        ["alert.assigned", "alert.escalated", "case.created"].sort(),
      );
      expect(newest.every((event) => event.actor === me!.name)).toBe(true);
      expect(after.activity.length).toBeLessThanOrEqual(10);
      const times = after.activity.map((event) => Date.parse(event.at));
      expect(times).toEqual([...times].sort((a, b) => b - a));
    });

    it("never lists sign-ins in the activity feed", async () => {
      await signedInAgent(t.app, ROLE_EMAILS.qa);
      const p = await pulse();
      expect(p.activity.some((event) => event.action.startsWith("auth."))).toBe(false);
    });
  });
});
