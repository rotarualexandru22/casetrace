import { and, asc, eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLog, sars, syntheticLabels, users } from "../../db/schema.js";
import { DEMO_REFERRALS, loadReferrals, REFILL_KEY_PREFIX } from "../../db/seed/referrals.js";
import {
  alertFactory,
  claim,
  fileSar,
  openCase,
  SAR_SECTIONS,
  type Agent,
  submitCase,
} from "../../test/alert-flow.js";
import { addTransactions, makeCustomer } from "../../test/factory.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";
import { DAY_MS } from "../cases/case-policy.js";
import { QUEUE_MINIMUM } from "./sar-assignment-service.js";
import { SAR_TAKES_PER_MINUTE } from "./sar-routes.js";

const filing = { sections: SAR_SECTIONS, priority: "medium", destination: "queue" };

describe("/api/sars", () => {
  let t: TestApp;
  let analyst: Agent;
  let other: Agent;
  let qa: Agent;
  let admin: Agent;
  let makeAlerts: Awaited<ReturnType<typeof alertFactory>>;

  beforeAll(async () => {
    t = createTestApp();
    [analyst, other, qa, admin] = (await Promise.all(
      [ROLE_EMAILS.analyst, ROLE_EMAILS.analyst2, ROLE_EMAILS.qa, ROLE_EMAILS.admin].map((email) =>
        signedInAgent(t.app, email),
      ),
    )) as [Agent, Agent, Agent, Agent];
    makeAlerts = await alertFactory(t.ctx.db, "SAR");
  });

  afterAll(async () => {
    await t.close();
  });

  const userId = async (email: string) => {
    const [row] = await t.ctx.db.select({ id: users.id }).from(users).where(eq(users.email, email));
    return row!.id;
  };

  const actionsFor = async (sarId: number) => {
    const rows = await t.ctx.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(and(eq(auditLog.entityType, "sar"), eq(auditLog.entityId, String(sarId))))
      .orderBy(asc(auditLog.id));
    return rows.map((r) => r.action);
  };

  async function draftFor(who: Agent, customerId: number, alertIds: number[] = []) {
    return who.post("/api/sars").send({ customerId, alertIds });
  }

  const filingOf = (draft: { body: { version: string } }) => ({
    ...filing,
    version: draft.body.version,
  });

  it("requires authentication and keeps QA read-only", async () => {
    expect((await request(t.app).get("/api/sars")).status).toBe(401);
    expect((await qa.get("/api/sars?view=all")).status).toBe(200);
    expect((await qa.post("/api/sars").send({ customerId: 1 })).status).toBe(403);
    expect((await qa.post("/api/sars/take-next")).status).toBe(403);
    expect((await admin.post("/api/sars/1/open-case")).status).toBe(403);
    expect((await analyst.post("/api/sars/1/assign").send({ assigneeId: 1 })).status).toBe(403);
  });

  it("prefills a draft from owned alerts and leaves the judgement to the author", async () => {
    const { ids, customerId } = await makeAlerts(85, 40);
    await claim(t.ctx.db, analyst, ...ids);
    const res = await draftFor(analyst, customerId, ids);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "draft", source: "analyst", alertCount: 2 });
    expect(res.body.sections).toMatchObject({ summary: "", reason: "" });
    expect(res.body.sections.who).toContain("Declared activity: Test fixture.");
    expect(res.body.sections.locations).toContain("Channels: cash.");
    expect(res.body.sections.timing).toBe("Flagged activity from 2026-09-01 to 2026-09-02.");
    expect(res.body.alerts.map((a: { status: string }) => a.status)).toEqual([
      "in_review",
      "in_review",
    ]);
  });

  it("keeps one draft per author and customer, private to its author", async () => {
    const { ids, customerId } = await makeAlerts(60, 60);
    await claim(t.ctx.db, analyst, ...ids);
    const first = await draftFor(analyst, customerId, [ids[0]!]);
    const second = await draftFor(analyst, customerId, [ids[1]!]);
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ id: first.body.id, alertCount: 2 });
    expect((await other.get(`/api/sars/${first.body.id}`)).status).toBe(404);
    const stolen = await other.post(`/api/sars/${first.body.id}/submit`).send(filingOf(second));
    expect(stolen.body.error.code).toBe("not_sar_author");
  });

  it("refuses alerts the analyst does not own or that belong to someone else", async () => {
    const first = await makeAlerts(60);
    const second = await makeAlerts(60);
    const unowned = await draftFor(analyst, first.customerId, first.ids);
    expect(unowned.body.error.code).toBe("not_alert_owner");
    await claim(t.ctx.db, analyst, ...first.ids);
    const mixed = await draftFor(analyst, second.customerId, first.ids);
    expect(mixed.body.error.code).toBe("mixed_customers");
  });

  it("files only a SAR with every required section", async () => {
    const { customerId } = await makeCustomer(t.ctx.db);
    const draft = await draftFor(analyst, customerId);
    const url = `/api/sars/${draft.body.id}`;
    const partial = { ...SAR_SECTIONS, reason: "" };
    const saved = await analyst
      .put(url)
      .send({ version: draft.body.version, sections: partial, priority: "low" });
    expect(saved.body.sections.reason).toBe("");
    const stale = await analyst.post(`${url}/submit`).send(filingOf(draft));
    expect(stale.body.error.code).toBe("stale_draft");
    const refused = await analyst
      .post(`${url}/submit`)
      .send({ ...filingOf(saved), sections: partial });
    expect(refused.status).toBe(400);
    const filed = await analyst.post(`${url}/submit`).send({ ...filingOf(saved), priority: "low" });
    expect(filed.body).toMatchObject({ status: "queued", priority: "low", assigneeId: null });
    const again = await analyst
      .put(url)
      .send({ version: filed.body.version, sections: SAR_SECTIONS, priority: "low" });
    expect(again.body.error.code).toBe("sar_not_draft");
    expect(await actionsFor(draft.body.id)).toEqual(["sar.created", "sar.saved", "sar.submitted"]);
  });

  it("escalates the alerts on filing and takes the priority from the strongest", async () => {
    const { ids, customerId } = await makeAlerts(85, 40);
    await claim(t.ctx.db, analyst, ...ids);
    const filed = await fileSar(analyst, customerId, { alertIds: ids, priority: "low" });
    expect(filed).toMatchObject({ status: "assigned", priority: "high" });
    const alert = await analyst.get(`/api/alerts/${ids[0]}`);
    expect(alert.body).toMatchObject({ status: "escalated", sarId: filed.id, caseId: null });
  });

  it("refuses to file once an alert in the draft is no longer held", async () => {
    const { ids, customerId } = await makeAlerts(60);
    await claim(t.ctx.db, analyst, ...ids);
    const draft = await draftFor(analyst, customerId, ids);
    expect((await analyst.post(`/api/alerts/${ids[0]}/release`)).status).toBe(200);
    const url = `/api/sars/${draft.body.id}`;
    const res = await analyst.post(`${url}/submit`).send(filingOf(draft));
    expect(res.body.error.code).toBe("not_alert_owner");

    expect((await other.post(`${url}/alerts/${ids[0]}/remove`)).body.error.code).toBe(
      "not_sar_author",
    );
    const removed = await analyst.post(`${url}/alerts/${ids[0]}/remove`);
    expect(removed.body.alertCount).toBe(0);
    expect((await analyst.post(`${url}/submit`).send(filingOf(removed))).status).toBe(200);
    expect(await actionsFor(draft.body.id)).toContain("sar.alert_removed");
  });

  it("extends a reused draft with later alerts and keeps referral sources apart", async () => {
    const { ids, customerId } = await makeAlerts(30, 85);
    await claim(t.ctx.db, analyst, ...ids);
    const first = await draftFor(analyst, customerId, [ids[0]!]);
    expect(first.body.priority).toBe("low");
    const second = await draftFor(analyst, customerId, [ids[1]!]);
    expect(second.body.priority).toBe("high");
    expect(second.body.sections.activity.split("\n")).toHaveLength(2);
    expect(second.body.sections.timing).toBe("Flagged activity from 2026-09-01 to 2026-09-02.");
    expect(await actionsFor(first.body.id)).toContain("sar.alerts_added");

    const referral = (source: string) => admin.post("/api/sars").send({ customerId, source });
    const branch = await referral("branch_staff");
    const service = await referral("customer_service");
    expect(service.body.id).not.toBe(branch.body.id);
    expect(service.body.source).toBe("customer_service");
  });

  it("discards a draft and leaves its alerts with the analyst", async () => {
    const { ids, customerId } = await makeAlerts(60);
    await claim(t.ctx.db, analyst, ...ids);
    const draft = await draftFor(analyst, customerId, ids);
    expect((await analyst.post(`/api/sars/${draft.body.id}/discard`)).status).toBe(204);
    expect((await analyst.get(`/api/sars/${draft.body.id}`)).status).toBe(404);
    expect((await analyst.get(`/api/alerts/${ids[0]}`)).body.status).toBe("in_review");
  });

  it("hands out the queue by priority, then age, and only once", async () => {
    // Older queued rows from earlier tests would come first, so this test starts empty.
    await t.ctx.db.update(sars).set({ status: "discarded" }).where(eq(sars.status, "queued"));
    const file = async (priority: string) => {
      const { customerId } = await makeCustomer(t.ctx.db);
      return (await fileSar(analyst, customerId, { destination: "queue", priority })).id;
    };
    const low = await file("low");
    const highOld = await file("high");
    const highNew = await file("high");

    const queue = await qa.get("/api/sars?view=queue");
    expect(queue.body.data.map((s: { id: number }) => s.id)).toEqual([highOld, highNew, low]);

    const taken = await Promise.all([
      analyst.post("/api/sars/take-next"),
      other.post("/api/sars/take-next"),
    ]);
    expect(taken.map((r) => (r.body as { id: number }).id).sort()).toEqual(
      [highOld, highNew].sort(),
    );
    expect((await analyst.post(`/api/sars/${highOld}/take`)).body.error.code).toBe(
      "sar_not_queued",
    );
    expect((await analyst.post(`/api/sars/${low}/take`)).body.status).toBe("assigned");
  });

  it("refills a short queue with new referrals about customers with alerts", async () => {
    await t.ctx.db.update(sars).set({ status: "discarded" }).where(eq(sars.status, "queued"));
    // The customer behind this alert has no SAR or case yet, so a refill can choose them.
    await makeAlerts(75);

    const taken = await analyst.post("/api/sars/take-next");
    expect(taken.status).toBe(200);
    expect(taken.body).toMatchObject({ status: "assigned" });
    expect(taken.body.source).not.toBe("analyst");

    const queued = await t.ctx.db.select().from(sars).where(eq(sars.status, "queued"));
    expect(queued).toHaveLength(QUEUE_MINIMUM - 1);
    const [handedOut] = await t.ctx.db.select().from(sars).where(eq(sars.id, taken.body.id));
    for (const sar of [...queued, handedOut!]) {
      expect(sar.referralKey?.startsWith(REFILL_KEY_PREFIX)).toBe(true);
    }
    const refilled = await t.ctx.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, "sar.referral_loaded"),
          eq(auditLog.entityId, String(taken.body.id)),
        ),
      );
    expect(refilled).toHaveLength(1);
  });

  it("leaves a SAR about another analyst's case customer for that case's owner", async () => {
    await t.ctx.db.update(sars).set({ status: "discarded" }).where(eq(sars.status, "queued"));
    // The SAR waits in the queue first; then another analyst opens a case from the alert.
    const { customerId, ids } = await makeAlerts(70);
    const waiting = await fileSar(analyst, customerId, { destination: "queue", priority: "high" });
    expect((await other.post(`/api/alerts/${ids[0]}/assign`)).status).toBe(200);

    const refused = await analyst.post(`/api/sars/${waiting.id}/take`);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe("case_owner_only");
    const next = await analyst.post("/api/sars/take-next");
    expect(next.body.id).not.toBe(waiting.id);
    expect((await other.post("/api/sars/take-next")).body.id).toBe(waiting.id);
  });

  it("lets an admin record a referral and assign it to an analyst", async () => {
    const { customerId } = await makeCustomer(t.ctx.db);
    expect((await admin.post("/api/sars").send({ customerId })).status).toBe(400);
    expect(
      (await analyst.post("/api/sars").send({ customerId, source: "branch_staff" })).status,
    ).toBe(400);
    const draft = await admin.post("/api/sars").send({ customerId, source: "branch_staff" });
    const url = `/api/sars/${draft.body.id}`;
    const self = await admin.post(`${url}/submit`).send({ ...filingOf(draft), destination: "me" });
    expect(self.status).toBe(400);
    expect((await admin.post(`${url}/submit`).send(filingOf(draft))).body.status).toBe("queued");

    const qaId = await userId(ROLE_EMAILS.qa);
    expect((await admin.post(`${url}/assign`).send({ assigneeId: qaId })).status).toBe(400);
    const assigneeId = await userId(ROLE_EMAILS.analyst2);
    const assigned = await admin.post(`${url}/assign`).send({ assigneeId });
    expect(assigned.body).toMatchObject({ status: "assigned", assigneeName: "Ben Analyst" });
    const notMine = await analyst.post(`${url}/open-case`);
    expect(notMine.body.error.code).toBe("sar_not_yours");
    expect((await other.post(`${url}/open-case`)).status).toBe(200);
  });

  it("opens a case from an assigned SAR with a due date from its priority", async () => {
    const { customerId } = await makeCustomer(t.ctx.db);
    const sar = await fileSar(analyst, customerId, { priority: "high" });
    const opened = await analyst.post(`/api/sars/${sar.id}/open-case`);
    expect(opened.body).toMatchObject({ priority: "high", alertCount: 0, highestScore: 0 });
    expect(Date.parse(opened.body.slaDueAt) - Date.parse(opened.body.openedAt)).toBe(10 * DAY_MS);
    const linked = await qa.get(`/api/cases/${opened.body.id}/sars`);
    expect(linked.body.data).toMatchObject([{ id: sar.id, status: "opened" }]);
    expect((await analyst.post(`/api/sars/${sar.id}/open-case`)).status).toBe(409);
  });

  it("sends a later SAR to the owner of the customer's open case, which it joins", async () => {
    const { ids, customerId } = await makeAlerts(30, 90);
    await claim(t.ctx.db, analyst, ids[0]!);
    const opened = await openCase(analyst, customerId, [ids[0]!]);
    await claim(t.ctx.db, other, ids[1]!);
    const later = await fileSar(other, customerId, { alertIds: [ids[1]!], destination: "me" });
    expect(later).toMatchObject({
      status: "assigned",
      assigneeName: "Ana Analyst",
      customerCase: { id: opened.id, acceptsSars: true },
    });
    const assigneeId = await userId(ROLE_EMAILS.analyst2);
    const moved = await admin.post(`/api/sars/${later.id}/assign`).send({ assigneeId });
    expect(moved.body.error.code).toBe("case_owner_only");

    const joined = await analyst.post(`/api/sars/${later.id}/open-case`);
    expect(joined.body).toMatchObject({ id: opened.id, priority: "high", alertCount: 2 });
  });

  it("moves other waiting SARs to whoever opens the customer's case", async () => {
    const { customerId } = await makeCustomer(t.ctx.db);
    const waiting = await fileSar(analyst, customerId, { destination: "queue" });
    const mine = await fileSar(other, customerId, { destination: "me" });
    expect((await other.post(`/api/sars/${mine.id}/open-case`)).status).toBe(200);
    const moved = await qa.get(`/api/sars/${waiting.id}`);
    expect(moved.body).toMatchObject({ status: "assigned", assigneeName: "Ben Analyst" });
    expect(await actionsFor(waiting.id)).toContain("sar.moved_to_case_owner");
  });

  it("adds no SAR to a case that is with QA", async () => {
    const { customerId } = await makeCustomer(t.ctx.db);
    const first = await fileSar(analyst, customerId);
    const caseId = (await analyst.post(`/api/sars/${first.id}/open-case`)).body.id;
    await analyst.post(`/api/cases/${caseId}/start`);
    await submitCase(analyst, caseId);
    const later = await fileSar(analyst, customerId);
    expect(later.customerCase).toMatchObject({ acceptsSars: false });
    const res = await analyst.post(`/api/sars/${later.id}/open-case`);
    expect(res.body.error.code).toBe("case_with_qa");
  });

  it("opens a single case when two SARs of a customer are opened at once", async () => {
    const { customerId } = await makeCustomer(t.ctx.db);
    const a = await fileSar(analyst, customerId, { destination: "me" });
    const b = await fileSar(other, customerId, { destination: "me" });
    const results = await Promise.all([
      analyst.post(`/api/sars/${a.id}/open-case`),
      other.post(`/api/sars/${b.id}/open-case`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it("lists as to-do only the drafts and unopened SARs of the caller", async () => {
    const { customerId } = await makeCustomer(t.ctx.db);
    const draft = await draftFor(analyst, customerId);
    const opened = await fileSar(other, (await makeCustomer(t.ctx.db)).customerId);
    await other.post(`/api/sars/${opened.id}/open-case`);
    const waiting = await fileSar(other, (await makeCustomer(t.ctx.db)).customerId);
    const ids = async (who: Agent) =>
      ((await who.get("/api/sars?view=todo&pageSize=100")).body.data as { id: number }[]).map(
        (s) => s.id,
      );
    expect(await ids(analyst)).toContain(draft.body.id);
    expect(await ids(other)).toContain(waiting.id);
    expect(await ids(other)).not.toContain(opened.id);
    expect(await ids(other)).not.toContain(draft.body.id);
  });

  it("reviews recent activity for a case that has no alerts", async () => {
    const { customerId, accountId } = await makeCustomer(t.ctx.db);
    await addTransactions(t.ctx.db, [
      { accountId, direction: "in", amount: "100.00", at: "2026-09-01T10:00:00Z", channel: "cash" },
    ]);
    const sar = await fileSar(analyst, customerId);
    const caseId = (await analyst.post(`/api/sars/${sar.id}/open-case`)).body.id;
    await analyst.post(`/api/cases/${caseId}/start`);
    const sent = await analyst
      .post(`/api/cases/${caseId}/rfis`)
      .send({ questions: SAR_SECTIONS.reason });
    const res = await qa.get(`/api/cases/${caseId}/rfis/${sent.body.rfis[0].id}/activity`);
    expect(res.body).toMatchObject({ sinceRfi: false, transactionCount: 0 });
    expect(res.body.transactions).toHaveLength(1);
  });

  it("loads demo referrals once", async () => {
    const { customerId } = await makeCustomer(t.ctx.db);
    await t.ctx.db.insert(syntheticLabels).values({ customerId, typology: "structuring" });
    const [referral] = DEMO_REFERRALS;
    expect(await loadReferrals(t.ctx, [referral!])).toBe(1);
    expect(await loadReferrals(t.ctx, [referral!])).toBe(0);
    const [row] = await t.ctx.db.select().from(sars).where(eq(sars.referralKey, referral!.key));
    expect(row).toMatchObject({ customerId, status: "queued", authorId: null });
  });
});

describe("taking the next SAR, rate limit", () => {
  let t: TestApp;
  let analyst: Agent;

  beforeAll(async () => {
    t = createTestApp();
    analyst = await signedInAgent(t.app, ROLE_EMAILS.analyst);
  });

  afterAll(async () => {
    await t.close();
  });

  it("turns away an analyst who takes more than the per-minute budget", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < SAR_TAKES_PER_MINUTE; i += 1) {
      statuses.push((await analyst.post("/api/sars/take-next")).status);
    }
    // The budget counts every take, whether it found a SAR or an empty queue.
    expect(statuses).not.toContain(429);
    const refused = await analyst.post("/api/sars/take-next");
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe("rate_limited");
  });
});
