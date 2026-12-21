import { QA_CHECKS, type CaseSubmissions } from "@casetrace/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLog, caseSubmissions, qaReviews, sars, users } from "../../db/schema.js";
import {
  alertFactory,
  claim,
  fileSar,
  investigate,
  openCase,
  submitCase,
  type Agent,
} from "../../test/alert-flow.js";
import { reviewBlock } from "./review-policy.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";

const checklist = (failed?: string) =>
  Object.fromEntries(QA_CHECKS.map((check) => [check, check === failed ? "fail" : "pass"]));

const returned = (submissionId: number) => ({
  submissionId,
  checklist: checklist("profile_assessed"),
  result: "returned",
  reasons: ["analysis_insufficient"],
  comment: "Compare the deposits with the declared activity.",
});

const approved = (submissionId: number) => ({
  submissionId,
  checklist: checklist(),
  result: "approved",
});

describe("QA review", () => {
  let t: TestApp;
  let analyst: Agent;
  let qa: Agent;
  let admin: Agent;
  let makeAlerts: Awaited<ReturnType<typeof alertFactory>>;

  beforeAll(async () => {
    t = createTestApp();
    [analyst, qa, admin] = (await Promise.all(
      [ROLE_EMAILS.analyst, ROLE_EMAILS.qa, ROLE_EMAILS.admin].map((email) =>
        signedInAgent(t.app, email),
      ),
    )) as [Agent, Agent, Agent];
    makeAlerts = await alertFactory(t.ctx.db, "REVIEW");
  });

  afterAll(async () => {
    await t.close();
  });

  // A case already waiting for QA, with its newest submission.
  async function waitingCase(outcome?: "close_after_review" | "escalate") {
    // Three deposits, enough for the structuring check to suggest its flag.
    const { ids, customerId } = await makeAlerts(60, 60, 60);
    await claim(t.ctx.db, analyst, ids[0]!, ids[1]!);
    const caseId = (await openCase(analyst, customerId, [ids[0]!])).id;
    await analyst.post(`/api/cases/${caseId}/start`);
    await submitCase(analyst, caseId, outcome);
    return { caseId, customerId, spareAlert: ids[1]!, latest: await latestOf(caseId) };
  }

  async function submissionsFor(who: Agent, caseId: number) {
    return (await who.get(`/api/cases/${caseId}/submissions`)).body as CaseSubmissions;
  }
  const latestOf = async (caseId: number) => (await submissionsFor(qa, caseId)).submissions[0]!;

  const review = (who: Agent, caseId: number, body: object) =>
    who.post(`/api/cases/${caseId}/review`).send(body);

  it("stores what was submitted and lists the case in the QA queue", async () => {
    const { caseId, latest } = await waitingCase();
    expect(latest).toMatchObject({
      version: 1,
      submittedByName: "Ana Analyst",
      review: null,
      snapshot: { outcome: "close_after_review", periodFrom: "2026-09-01" },
    });
    expect(latest.snapshot.alerts).toHaveLength(1);
    expect(latest.snapshot.sars).toHaveLength(1);
    // Suggestions the analyst left open are part of what QA reads.
    expect(latest.snapshot.redFlags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "cash_below_threshold", decision: "confirmed" }),
        expect.objectContaining({ code: "no_economic_purpose", decision: "confirmed" }),
      ]),
    );

    expect((await request(t.app).get("/api/reviews")).status).toBe(401);
    const queue = await qa.get("/api/reviews?pageSize=100");
    expect(queue.body.data.map((item: { caseId: number }) => item.caseId)).toContain(caseId);
  });

  it("lets only a QA reviewer decide", async () => {
    const { caseId, latest } = await waitingCase();
    expect((await submissionsFor(qa, caseId)).reviewBlock).toBeNull();
    expect((await submissionsFor(analyst, caseId)).reviewBlock).toContain("QA reviewer");
    expect((await review(analyst, caseId, approved(latest.id))).status).toBe(403);
    expect((await review(admin, caseId, approved(latest.id))).status).toBe(403);
  });

  it("keeps the SAR author from reviewing their own report", async () => {
    const { caseId, latest } = await waitingCase();
    const [reviewer] = await t.ctx.db.select().from(users).where(eq(users.email, ROLE_EMAILS.qa));
    await t.ctx.db.update(sars).set({ authorId: reviewer!.id }).where(eq(sars.caseId, caseId));
    expect((await submissionsFor(qa, caseId)).reviewBlock).toContain("another reviewer");
    const res = await review(qa, caseId, approved(latest.id));
    expect(res.body.error.code).toBe("review_not_allowed");
  });

  it("never lets the case owner decide, whatever their role", () => {
    const user = { id: 7, email: "q@example.com", name: "Q", role: "qa" as const };
    const item = { status: "pending_qa" as const, ownerId: 7, sarAuthorIds: [null] };
    expect(reviewBlock(user, item)).toContain("another reviewer");
    expect(reviewBlock(user, { ...item, ownerId: 8 })).toBeNull();
  });

  it("approves only a full checklist, and returns only with a reason and a comment", async () => {
    const { caseId, latest } = await waitingCase();
    const invalid = [
      { ...approved(latest.id), checklist: checklist("facts_match") },
      { ...approved(latest.id), checklist: { facts_match: "pass" } },
      { ...returned(latest.id), reasons: [] },
      { ...returned(latest.id), comment: "" },
    ];
    for (const body of invalid) {
      expect((await review(qa, caseId, body)).status).toBe(400);
    }
  });

  it("returns a case for rework, then closes the resubmission after review", async () => {
    const { caseId, customerId, latest } = await waitingCase();
    const back = await review(qa, caseId, returned(latest.id));
    expect(back.body).toMatchObject({ status: "in_progress", returned: true });
    const mine = await analyst.get(`/api/cases?customerId=${customerId}`);
    expect(mine.body.data[0]).toMatchObject({ returned: true });

    const again = await submitCase(analyst, caseId);
    expect(again).toMatchObject({ status: "pending_qa", returned: false });
    const second = await latestOf(caseId);
    expect(second.version).toBe(2);
    const old = await review(qa, caseId, approved(latest.id));
    expect(old.body.error.code).toBe("stale_submission");

    const closed = await review(qa, caseId, approved(second.id));
    expect(closed.body).toMatchObject({ status: "closed_reviewed", slaBreached: false });
    const history = (await submissionsFor(qa, caseId)).submissions;
    expect(history.map((s) => s.review?.result)).toEqual(["approved", "returned"]);
    expect(history[1]?.review).toMatchObject({ reasons: ["analysis_insufficient"] });
    const twice = await review(qa, caseId, approved(second.id));
    expect(twice.body.error.code).toBe("review_not_allowed");
  });

  it("still reviews a case when a SAR arrives with QA, but not its resubmission", async () => {
    const approvedCase = await waitingCase();
    await fileSar(analyst, approvedCase.customerId);
    const closed = await review(qa, approvedCase.caseId, approved(approvedCase.latest.id));
    expect(closed.body.status).toBe("closed_reviewed");

    const { caseId, customerId, latest } = await waitingCase();
    const later = await fileSar(analyst, customerId);
    expect((await review(qa, caseId, returned(latest.id))).status).toBe(200);
    const { version } = await investigate(analyst, caseId);
    const submit = () => analyst.post(`/api/cases/${caseId}/submit`).send({ version });
    expect((await submit()).body.error.code).toBe("investigation_incomplete");
    expect((await analyst.post(`/api/sars/${later.id}/open-case`)).status).toBe(200);
    expect((await submit()).body.status).toBe("pending_qa");
  });

  it("closes an escalation as escalated and frees the customer for a new case", async () => {
    const { caseId, customerId, spareAlert, latest } = await waitingCase("escalate");
    const closed = await review(qa, caseId, approved(latest.id));
    expect(closed.body.status).toBe("closed_escalated");
    const next = await openCase(analyst, customerId, [spareAlert]);
    expect(next.id).not.toBe(caseId);
  });

  it("records one decision when two arrive at once", async () => {
    const { caseId, latest } = await waitingCase();
    const results = await Promise.all([
      review(qa, caseId, approved(latest.id)),
      review(qa, caseId, returned(latest.id)),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it("never changes a stored submission or review", async () => {
    const { caseId, latest } = await waitingCase();
    await review(qa, caseId, approved(latest.id));
    await expect(
      t.ctx.db.update(caseSubmissions).set({ version: 9 }).where(eq(caseSubmissions.id, latest.id)),
    ).rejects.toThrow();
    await expect(
      t.ctx.db.delete(qaReviews).where(eq(qaReviews.submissionId, latest.id)),
    ).rejects.toThrow();
  });

  it("shows the audit trail of the case, its SAR and its alerts", async () => {
    const { caseId, latest } = await waitingCase();
    await review(qa, caseId, approved(latest.id));
    const res = await qa.get(`/api/cases/${caseId}/audit?pageSize=100`);
    const actions = res.body.data.map((entry: { action: string }) => entry.action);
    expect(actions[0]).toBe("case.approved");
    expect(actions).toEqual(
      expect.arrayContaining(["sar.submitted", "alert.escalated", "case.created"]),
    );
    expect(res.body.data[0]).toMatchObject({ actorName: "Quinn Reviewer", entityId: caseId });
    expect((await qa.get("/api/cases/999999/audit")).status).toBe(404);
    // An entry from before the record existed belonged to an earlier one with the same id.
    await t.ctx.db.insert(auditLog).values({
      action: "case.approved",
      entityType: "case",
      entityId: String(caseId),
      at: new Date("2020-01-01T00:00:00Z"),
    });
    const after = await qa.get(`/api/cases/${caseId}/audit?pageSize=100`);
    expect(after.body.total).toBe(res.body.total);
  });
});
