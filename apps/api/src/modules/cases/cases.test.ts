import { and, asc, eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { alerts, alertTransactions, auditLog, cases, ruleRuns, rules } from "../../db/schema.js";
import { ensureRules } from "../../rules-engine/engine.js";
import { addTransactions, makeCustomer } from "../../test/factory.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";
import { DAY_MS } from "./case-policy.js";

type Agent = Awaited<ReturnType<typeof signedInAgent>>;

const text = "Explain the source of the cash deposits.";

describe("/api/cases", () => {
  let t: TestApp;
  let analyst: Agent;
  let other: Agent;
  let qa: Agent;
  let ruleId: number;
  let runId: number;

  beforeAll(async () => {
    t = createTestApp();
    [analyst, other, qa] = (await Promise.all(
      [ROLE_EMAILS.analyst, ROLE_EMAILS.analyst2, ROLE_EMAILS.qa].map((email) =>
        signedInAgent(t.app, email),
      ),
    )) as [Agent, Agent, Agent];
    await ensureRules(t.ctx.db);
    const [rule] = await t.ctx.db.select().from(rules).where(eq(rules.code, "STRUCTURING"));
    const [run] = await t.ctx.db
      .insert(ruleRuns)
      .values({
        windowStart: new Date("2026-09-01"),
        windowEnd: new Date("2026-10-01"),
        status: "completed",
      })
      .returning({ id: ruleRuns.id });
    ruleId = rule!.id;
    runId = run!.id;
  });

  afterAll(async () => {
    await t.close();
  });

  // A new customer with one alert per score, each flagging one transaction, plus one clean payment.
  async function makeAlerts(...scores: number[]) {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    const txIds = await addTransactions(t.ctx.db, [
      ...scores.map((_, i) => ({
        accountId,
        direction: "in" as const,
        amount: "9700.00",
        at: `2026-09-0${i + 1}T10:00:00Z`,
        channel: "cash" as const,
      })),
      { accountId, direction: "out", amount: "50.00", at: "2026-09-20T10:00:00Z" },
    ]);
    const rows = await t.ctx.db
      .insert(alerts)
      .values(
        scores.map((score, i) => ({
          ruleId,
          ruleVersion: 1,
          runId,
          customerId,
          score,
          dedupeKey: `CASE:${customerId}:${i}`,
          periodStart: new Date(`2026-09-0${i + 1}T10:00:00Z`),
          periodEnd: new Date(`2026-09-0${i + 1}T10:00:00Z`),
          evidence: { summary: `Alert ${i}`, metrics: {}, params: {}, transactionCount: 1 },
        })),
      )
      .returning({ id: alerts.id });
    const ids = rows.map((r) => r.id);
    await t.ctx.db
      .insert(alertTransactions)
      .values(ids.map((alertId, i) => ({ alertId, transactionId: txIds[i]! })));
    return { customerId, ids };
  }

  async function claim(who: Agent, ...ids: number[]) {
    for (const id of ids) expect((await who.post(`/api/alerts/${id}/assign`)).status).toBe(200);
  }

  // Opens a case for a fresh customer and moves it into investigation.
  async function startedCase(score = 60) {
    const { ids, customerId } = await makeAlerts(score);
    await claim(analyst, ...ids);
    const created = await analyst.post("/api/cases").send({ alertIds: ids });
    const caseId: number = created.body.id;
    expect((await analyst.post(`/api/cases/${caseId}/start`)).status).toBe(200);
    return { caseId, customerId };
  }

  async function sentRfi() {
    const { caseId } = await startedCase();
    const res = await analyst.post(`/api/cases/${caseId}/rfis`).send({ questions: text });
    expect(res.status).toBe(201);
    const base = `/api/cases/${caseId}/rfis/${res.body.rfis[0].id}`;
    return { caseId, base };
  }

  const actionsFor = async (caseId: number) => {
    const rows = await t.ctx.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(and(eq(auditLog.entityType, "case"), eq(auditLog.entityId, String(caseId))))
      .orderBy(asc(auditLog.id));
    return rows.map((r) => r.action);
  };

  it("requires authentication and keeps writing to analysts", async () => {
    expect((await request(t.app).get("/api/cases")).status).toBe(401);
    expect((await qa.get("/api/cases")).status).toBe(200);
    expect((await qa.post("/api/cases").send({ alertIds: [1] })).status).toBe(403);
    expect((await qa.post("/api/cases/1/start")).status).toBe(403);
    expect((await qa.post("/api/cases/1/rfis/1/fast-forward")).status).toBe(403);
  });

  it("opens a case from owned alerts and derives priority and due date", async () => {
    const { ids, customerId } = await makeAlerts(85, 40);
    await claim(analyst, ...ids);
    const res = await analyst.post("/api/cases").send({ alertIds: ids });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: "open",
      priority: "high",
      assigneeName: "Ana Analyst",
      alertCount: 2,
      highestScore: 85,
      daysOpen: 0,
      slaBreached: false,
      customer: { id: customerId },
    });
    const sla = Date.parse(res.body.slaDueAt) - Date.parse(res.body.openedAt);
    expect(sla).toBe(10 * DAY_MS);
    expect(res.body.alerts.map((a: { status: string }) => a.status)).toEqual([
      "escalated",
      "escalated",
    ]);

    const alert = await analyst.get(`/api/alerts/${ids[0]}`);
    expect(alert.body).toMatchObject({ caseId: res.body.id, customerCase: { id: res.body.id } });
    expect(await actionsFor(res.body.id)).toEqual(["case.created"]);
  });

  it("refuses alerts that are unowned, mixed or already covered by an open case", async () => {
    const first = await makeAlerts(60, 60);
    const second = await makeAlerts(60);
    const [a, b] = first.ids as [number, number];

    const unowned = await analyst.post("/api/cases").send({ alertIds: [a] });
    expect(unowned.body.error.code).toBe("not_alert_owner");

    await claim(analyst, a, second.ids[0]!);
    const mixed = await analyst.post("/api/cases").send({ alertIds: [a, second.ids[0]] });
    expect(mixed.body.error.code).toBe("mixed_customers");
    expect((await other.post("/api/cases").send({ alertIds: [a] })).status).toBe(409);

    expect((await analyst.post("/api/cases").send({ alertIds: [a] })).status).toBe(201);
    await claim(analyst, b);
    const duplicate = await analyst.post("/api/cases").send({ alertIds: [b] });
    expect(duplicate.body.error.code).toBe("case_exists");
  });

  it("lets only one of two simultaneous requests open the customer's case", async () => {
    const { ids } = await makeAlerts(60, 60);
    await claim(analyst, ids[0]!);
    await claim(other, ids[1]!);
    const results = await Promise.all([
      analyst.post("/api/cases").send({ alertIds: [ids[0]] }),
      other.post("/api/cases").send({ alertIds: [ids[1]] }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it("raises priority when a stronger alert joins, counting from the opening date", async () => {
    const { ids } = await makeAlerts(30, 90);
    await claim(analyst, ...ids);
    const created = await analyst.post("/api/cases").send({ alertIds: [ids[0]] });
    expect(created.body.priority).toBe("low");
    const res = await analyst.post(`/api/cases/${created.body.id}/alerts`).send({
      alertIds: [ids[1]],
    });
    expect(res.body).toMatchObject({ priority: "high", alertCount: 2 });
    expect(Date.parse(res.body.slaDueAt) - Date.parse(res.body.openedAt)).toBe(10 * DAY_MS);
  });

  it("changes priority only with a reason, and only for the owner", async () => {
    const { caseId } = await startedCase(60);
    const url = `/api/cases/${caseId}/priority`;
    expect((await analyst.post(url).send({ priority: "high", reason: "no" })).status).toBe(400);
    const stranger = await other.post(url).send({ priority: "high", reason: text });
    expect(stranger.body.error.code).toBe("not_case_owner");
    const res = await analyst.post(url).send({ priority: "high", reason: text });
    expect(res.body.priority).toBe("high");
    expect(Date.parse(res.body.slaDueAt) - Date.parse(res.body.openedAt)).toBe(10 * DAY_MS);
  });

  it("refuses moves the state machine does not allow", async () => {
    const { ids } = await makeAlerts(60);
    await claim(analyst, ...ids);
    const { body } = await analyst.post("/api/cases").send({ alertIds: ids });
    const base = `/api/cases/${body.id}`;

    const early = await analyst.post(`${base}/rfis`).send({ questions: text });
    expect(early.body.error.code).toBe("invalid_case_status");
    expect((await analyst.post(`${base}/submit`).send({ summary: text })).status).toBe(409);

    await analyst.post(`${base}/start`);
    expect((await analyst.post(`${base}/start`)).status).toBe(409);
    await analyst.post(`${base}/rfis`).send({ questions: text });
    expect((await analyst.post(`${base}/submit`).send({ summary: text })).status).toBe(409);
    expect((await analyst.post(`${base}/rfis`).send({ questions: text })).status).toBe(409);
  });

  it("takes an RFI through both reminders to no response and on to QA", async () => {
    const { caseId, base } = await sentRfi();
    const decide = { outcome: "no_response", comment: text };

    expect((await analyst.post(`${base}/decision`).send(decide)).body.error.code).toBe(
      "decision_not_due",
    );
    expect((await analyst.post(`${base}/reminders`).send({ reminder: "first" })).status).toBe(409);

    for (const reminder of ["first", "final"]) {
      expect((await analyst.post(`${base}/fast-forward`)).status).toBe(200);
      expect((await analyst.post(`${base}/fast-forward`)).body.error.code).toBe("step_pending");
      expect((await analyst.post(`${base}/reminders`).send({ reminder })).status).toBe(200);
    }

    const due = await analyst.post(`${base}/fast-forward`);
    expect(due.body.rfis[0]).toMatchObject({ stage: "decision_due", overdue: true });
    expect(due.body.rfiStage).toBe("decision_due");

    const closed = await analyst.post(`${base}/decision`).send(decide);
    expect(closed.body).toMatchObject({ status: "in_progress", rfiStage: null });
    expect(closed.body.rfis[0]).toMatchObject({ outcome: "no_response", stage: "closed" });

    const submitted = await analyst.post(`/api/cases/${caseId}/submit`).send({ summary: text });
    expect(submitted.body.status).toBe("pending_qa");
    expect(submitted.body.notes.at(-1).body).toContain("Submitted to QA");
    expect((await analyst.post(`/api/cases/${caseId}/notes`).send({ body: text })).status).toBe(
      409,
    );

    const actions = await actionsFor(caseId);
    expect(actions).toEqual([
      "case.created",
      "case.started",
      "case.rfi_sent",
      "case.awaiting_rfi",
      "case.rfi_fast_forwarded",
      "case.rfi_reminder_recorded",
      "case.rfi_fast_forwarded",
      "case.rfi_reminder_recorded",
      "case.rfi_fast_forwarded",
      "case.rfi_decided",
      "case.rfi_closed",
      "case.note_added",
      "case.submitted_to_qa",
    ]);
  });

  it("requires a reply before it can be judged, and labels simulated ones", async () => {
    const { base } = await sentRfi();
    const decide = { outcome: "satisfactory", comment: text };
    expect((await analyst.post(`${base}/decision`).send(decide)).body.error.code).toBe(
      "reply_missing",
    );
    const replied = await analyst.post(`${base}/simulate-reply`).send({ reply: "partial" });
    expect(replied.body.rfis[0]).toMatchObject({
      stage: "reply_received",
      responseSimulated: true,
    });
    expect((await analyst.post(`${base}/response`).send({ response: text })).status).toBe(409);
    const closed = await analyst.post(`${base}/decision`).send(decide);
    expect(closed.body.status).toBe("in_progress");
    expect((await analyst.post(`${base}/fast-forward`)).status).toBe(409);
  });

  it("does not reach an RFI through another case", async () => {
    const first = await sentRfi();
    const second = await sentRfi();
    const foreign = first.base.split("/").pop();
    const res = await analyst.post(`/api/cases/${second.caseId}/rfis/${foreign}/fast-forward`);
    expect(res.status).toBe(404);
  });

  it("refuses every change from an analyst who does not own the case", async () => {
    const { caseId, base } = await sentRfi();
    const root = `/api/cases/${caseId}`;
    const attempts: [string, object][] = [
      [`${root}/start`, {}],
      [`${root}/alerts`, { alertIds: [1] }],
      [`${root}/notes`, { body: text }],
      [`${root}/submit`, { summary: text }],
      [`${root}/rfis`, { questions: text }],
      [`${base}/reminders`, { reminder: "first" }],
      [`${base}/response`, { response: text }],
      [`${base}/decision`, { outcome: "insufficient", comment: text }],
      [`${base}/simulate-reply`, { reply: "evasive" }],
      [`${base}/fast-forward`, {}],
    ];
    for (const [url, body] of attempts) {
      const res = await other.post(url).send(body);
      expect(res.body.error.code, url).toBe("not_case_owner");
    }
  });

  it("records an insufficient reply", async () => {
    const { base } = await sentRfi();
    await analyst.post(`${base}/response`).send({ response: text });
    const res = await analyst.post(`${base}/decision`).send({
      outcome: "insufficient",
      comment: text,
    });
    expect(res.body).toMatchObject({ status: "in_progress" });
    expect(res.body.rfis[0]).toMatchObject({ outcome: "insufficient", responseSimulated: false });
  });

  it("keeps priority for a weaker alert and takes no alerts once with QA", async () => {
    const { ids } = await makeAlerts(90, 30, 40);
    const [strong, weak, late] = ids as [number, number, number];
    await claim(analyst, strong, weak, late);
    const created = await analyst.post("/api/cases").send({ alertIds: [strong] });
    const root = `/api/cases/${created.body.id}`;

    const added = await analyst.post(`${root}/alerts`).send({ alertIds: [weak] });
    expect(added.body).toMatchObject({ priority: "high", slaDueAt: created.body.slaDueAt });
    const entries = await t.ctx.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(and(eq(auditLog.entityType, "alert"), eq(auditLog.entityId, String(weak))));
    expect(entries.map((e) => e.action)).toContain("alert.escalated");

    const foreign = await makeAlerts(60);
    await claim(analyst, ...foreign.ids);
    const mixed = await analyst.post(`${root}/alerts`).send({ alertIds: foreign.ids });
    expect(mixed.body.error.code).toBe("mixed_customers");

    const lateAlert = () => analyst.get(`/api/alerts/${late}`);
    expect((await lateAlert()).body.customerCase).toMatchObject({ acceptsAlerts: true });
    await analyst.post(`${root}/start`);
    await analyst.post(`${root}/submit`).send({ summary: text });
    expect((await lateAlert()).body.customerCase).toMatchObject({ acceptsAlerts: false });
    const refused = await analyst.post(`${root}/alerts`).send({ alertIds: [late] });
    expect(refused.body.error.code).toBe("invalid_case_status");
  });

  it("rejects text the database cannot store", async () => {
    const { caseId } = await startedCase();
    const res = await analyst
      .post(`/api/cases/${caseId}/notes`)
      .send({ body: `A note with a ${String.fromCharCode(0)} character` });
    expect(res.status).toBe(400);
  });

  it("shows the timeline with the case's flagged transactions marked", async () => {
    const { caseId } = await startedCase();
    const all = await qa.get(`/api/cases/${caseId}/transactions`);
    expect(all.body.total).toBe(2);
    expect(all.body.data.map((x: { alertIds: number[] }) => x.alertIds.length)).toEqual([0, 1]);
    const flagged = await qa.get(`/api/cases/${caseId}/transactions?flagged=true`);
    expect(flagged.body.total).toBe(1);
  });

  it("reviews later activity when nothing was booked since the RFI", async () => {
    const { base } = await sentRfi();
    // Moving the send date back must not turn the case's older alerts into new ones.
    expect((await analyst.post(`${base}/fast-forward`)).status).toBe(200);
    const res = await qa.get(`${base}/activity`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ sinceRfi: false, transactionCount: 0, alertCount: 0 });
    expect(res.body.transactions).toHaveLength(1);
  });

  it("flags breached cases and filters on them", async () => {
    const { caseId, customerId } = await startedCase();
    const openedAt = new Date(Date.now() - 25 * DAY_MS);
    await t.ctx.db
      .update(cases)
      .set({ openedAt, slaDueAt: new Date(openedAt.getTime() + 20 * DAY_MS) })
      .where(eq(cases.id, caseId));
    const res = await qa.get(`/api/cases?breached=true&customerId=${customerId}`);
    expect(res.body.total).toBe(1);
    expect(res.body.data[0]).toMatchObject({ id: caseId, daysOpen: 25, slaBreached: true });
    const none = await qa.get(`/api/cases?priority=low&customerId=${customerId}`);
    expect(none.body.total).toBe(0);
    expect((await qa.get("/api/cases?status=done")).status).toBe(400);
  });
});
