import type { Investigation, RedFlagState } from "@casetrace/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  alertFactory,
  claim,
  fileSar,
  investigate,
  openCase,
  REVIEW_PERIOD,
  SAR_SECTIONS,
  type Agent,
} from "../../test/alert-flow.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";

const summary = SAR_SECTIONS.summary;

describe("/api/cases/:id/investigation", () => {
  let t: TestApp;
  let analyst: Agent;
  let other: Agent;
  let qa: Agent;
  let makeAlerts: Awaited<ReturnType<typeof alertFactory>>;

  beforeAll(async () => {
    t = createTestApp();
    [analyst, other, qa] = (await Promise.all(
      [ROLE_EMAILS.analyst, ROLE_EMAILS.analyst2, ROLE_EMAILS.qa].map((email) =>
        signedInAgent(t.app, email),
      ),
    )) as [Agent, Agent, Agent];
    makeAlerts = await alertFactory(t.ctx.db, "INVESTIGATION");
  });

  afterAll(async () => {
    await t.close();
  });

  // A case on three cash deposits of 9,700 euros, optionally already under investigation.
  async function newCase(start = true) {
    const { ids, customerId } = await makeAlerts(60, 60, 60);
    await claim(t.ctx.db, analyst, ...ids);
    const caseId = (await openCase(analyst, customerId, ids)).id;
    if (start) await analyst.post(`/api/cases/${caseId}/start`);
    const url = `/api/cases/${caseId}/investigation`;
    return { caseId, url };
  }

  const view = async (url: string) => (await analyst.get(url)).body as Investigation;
  const flag = (item: Investigation, code: string): RedFlagState | undefined =>
    item.redFlags.find((f) => f.code === code);

  const saveScope = (url: string, version: string | null, period = REVIEW_PERIOD) =>
    analyst.put(`${url}/scope`).send({ version, sarSummary: summary, ...period });

  it("is readable when signed in and written only by the case owner", async () => {
    const { url } = await newCase();
    expect((await request(t.app).get(url)).status).toBe(401);
    expect((await qa.get(url)).status).toBe(200);
    const body = { version: null, analysis: summary };
    expect((await qa.put(`${url}/analysis`).send(body)).status).toBe(403);
    expect((await other.put(`${url}/analysis`).send(body)).body.error.code).toBe("not_case_owner");
    expect((await analyst.get("/api/cases/999999/investigation")).status).toBe(404);
  });

  it("starts empty and lists what blocks submission", async () => {
    const { url } = await newCase(false);
    const empty = await view(url);
    expect(empty).toMatchObject({ version: null, scope: null, redFlags: [] });
    expect(empty.missing).toHaveLength(4);
    const early = await analyst.put(`${url}/analysis`).send({ version: null, analysis: summary });
    expect(early.body.error.code).toBe("invalid_case_status");
  });

  it("shows money moved, concentration and suggested flags for the review period", async () => {
    const { url } = await newCase();
    const res = await saveScope(url, null);
    expect(res.status).toBe(200);
    const item = res.body as Investigation;
    expect(item.scope).toMatchObject({
      moneyIn: "29100.00",
      moneyOut: "50.00",
      countIn: 3,
      countOut: 1,
      topSenders: [{ name: "Cash", amount: "29100.00", transactionCount: 3, share: 100 }],
    });
    expect(flag(item, "cash_below_threshold")).toMatchObject({
      origin: "suggested",
      // A suggested flag counts as confirmed until the analyst removes it.
      decision: "confirmed",
    });
    expect(flag(item, "cash_below_threshold")?.evidence).toContain("3 deposits");

    const quiet = await saveScope(url, item.version, {
      periodFrom: "2025-01-01",
      periodTo: "2025-01-31",
    });
    expect(quiet.body.scope).toMatchObject({ moneyIn: "0.00", countIn: 0, topSenders: [] });
    expect(quiet.body.redFlags).toEqual([]);
  });

  it("rejects an impossible period", async () => {
    const { url } = await newCase();
    for (const period of [
      { periodFrom: "2026-09-30", periodTo: "2026-09-01" },
      { periodFrom: "2020-01-01", periodTo: "2026-09-01" },
      { periodFrom: "2026-02-30", periodTo: "2026-03-01" },
      { periodFrom: "0000-01-01", periodTo: "0000-02-01" },
    ]) {
      expect((await saveScope(url, null, period)).status, period.periodFrom).toBe(400);
    }
  });

  it("keeps suggested flags confirmed until removed, and deletes manual ones", async () => {
    const { url } = await newCase();
    await saveScope(url, null);
    const decide = async (code: string, decision: string | null) =>
      (await analyst.put(`${url}/red-flags/${code}`).send({ decision })).body as Investigation;

    const confirmed = await decide("cash_below_threshold", "confirmed");
    expect(flag(confirmed, "cash_below_threshold")).toMatchObject({
      origin: "suggested",
      decision: "confirmed",
    });
    const manual = await decide("no_economic_purpose", "confirmed");
    expect(flag(manual, "no_economic_purpose")).toMatchObject({ origin: "manual", evidence: null });

    const removed = await decide("cash_below_threshold", "dismissed");
    expect(flag(removed, "cash_below_threshold")?.decision).toBe("dismissed");
    // Clearing a decision on a suggested flag brings it back as confirmed.
    const back = await decide("cash_below_threshold", null);
    expect(flag(back, "cash_below_threshold")?.decision).toBe("confirmed");
    const deleted = await decide("no_economic_purpose", null);
    expect(flag(deleted, "no_economic_purpose")).toBeUndefined();
    expect((await analyst.put(`${url}/red-flags/made_up`).send({ decision: null })).status).toBe(
      404,
    );
  });

  it("starts suggested flags over when the period changes, keeping manual ones", async () => {
    const { url } = await newCase();
    const first = await saveScope(url, null);
    expect(first.status).toBe(200);
    for (const code of ["cash_below_threshold", "no_economic_purpose"]) {
      await analyst.put(`${url}/red-flags/${code}`).send({ decision: "confirmed" });
    }
    const quiet = await saveScope(url, (await view(url)).version, {
      periodFrom: "2025-01-01",
      periodTo: "2025-01-31",
    });
    expect(quiet.body.redFlags.map((f: RedFlagState) => f.code)).toEqual(["no_economic_purpose"]);
  });

  it("counts both ends of the review period in full", async () => {
    const { url } = await newCase();
    const day = await saveScope(url, null, { periodFrom: "2026-09-01", periodTo: "2026-09-02" });
    expect(day.body.scope).toMatchObject({ moneyIn: "19400.00", countIn: 2, countOut: 0 });
  });

  it("rejects a save made on an older copy", async () => {
    const { url } = await newCase();
    const first = await saveScope(url, null);
    expect((await saveScope(url, null)).body.error.code).toBe("stale_investigation");
    await analyst.put(`${url}/red-flags/no_economic_purpose`).send({ decision: "confirmed" });
    const outdated = await analyst
      .put(`${url}/analysis`)
      .send({ version: first.body.version, analysis: summary });
    expect(outdated.body.error.code).toBe("stale_investigation");
  });

  it("needs a confirmed red flag to escalate", async () => {
    const { caseId, url } = await newCase();
    const done = await investigate(analyst, caseId, "escalate");
    expect(done.missing).toEqual([]);
    // Removing every flag, suggested ones included, leaves nothing confirmed.
    let bare = done;
    for (const { code } of done.redFlags) {
      bare = (await analyst.put(`${url}/red-flags/${code}`).send({ decision: "dismissed" }))
        .body as Investigation;
    }
    expect(bare.missing).toEqual(["Confirm at least one red flag to escalate."]);
    const res = await analyst.post(`/api/cases/${caseId}/submit`).send({ version: bare.version });
    expect(res.body.error.code).toBe("investigation_incomplete");
  });

  it("waits for every filed SAR of the customer to join the case", async () => {
    const { ids, customerId } = await makeAlerts(60);
    await claim(t.ctx.db, analyst, ...ids);
    const caseId = (await openCase(analyst, customerId, ids)).id;
    await analyst.post(`/api/cases/${caseId}/start`);
    const { version } = await investigate(analyst, caseId);
    const later = await fileSar(other, customerId);

    const url = `/api/cases/${caseId}/investigation`;
    const blocked = await view(url);
    expect(blocked.waitingSarIds).toEqual([later.id]);
    expect(blocked.missing).toEqual(["Add every waiting SAR of this customer to the case."]);
    const submit = () => analyst.post(`/api/cases/${caseId}/submit`).send({ version });
    expect((await submit()).body.error.code).toBe("investigation_incomplete");

    expect((await analyst.post(`/api/sars/${later.id}/open-case`)).status).toBe(200);
    expect((await view(url)).waitingSarIds).toEqual([]);
    expect((await submit()).body.status).toBe("pending_qa");
  });

  it("submits only a complete investigation that matches what the analyst saw", async () => {
    const { caseId, url } = await newCase();
    const saved = await saveScope(url, null);
    const submit = (version: string) =>
      analyst.post(`/api/cases/${caseId}/submit`).send({ version });
    expect((await submit(saved.body.version)).body.error.code).toBe("investigation_incomplete");
    const done = await investigate(analyst, caseId);
    expect((await submit(saved.body.version)).body.error.code).toBe("stale_investigation");
    expect((await submit(done.version!)).body.status).toBe("pending_qa");
    const locked = await analyst
      .put(`${url}/analysis`)
      .send({ version: done.version, analysis: summary });
    expect(locked.body.error.code).toBe("invalid_case_status");
  });
});
