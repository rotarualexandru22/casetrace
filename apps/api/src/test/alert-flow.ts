import type { CaseDetail, Investigation, InvestigationOutcome, SarDetail } from "@casetrace/shared";
import { eq } from "drizzle-orm";
import { expect } from "vitest";
import type { DbOrTx } from "../db/client.js";
import { alerts, alertTransactions, ruleRuns, rules } from "../db/schema.js";
import { ensureRules } from "../rules-engine/engine.js";
import { addTransactions, makeCustomer } from "./factory.js";
import type { signedInAgent } from "./test-app.js";

export type Agent = Awaited<ReturnType<typeof signedInAgent>>;

export const SAR_SECTIONS = {
  summary: "Repeated cash deposits just below the reporting threshold.",
  who: "The account holder and their only current account.",
  locations: "Cash deposits booked in the customer's home country.",
  reason: "The pattern does not fit the declared activity.",
  activity: "",
  timing: "",
  method: "",
};

// Returns a factory for a new customer with one alert per score, each flagging one transaction.
export async function alertFactory(db: DbOrTx, dedupePrefix: string) {
  await ensureRules(db);
  const [rule] = await db.select().from(rules).where(eq(rules.code, "STRUCTURING"));
  const [run] = await db
    .insert(ruleRuns)
    .values({
      windowStart: new Date("2026-09-01"),
      windowEnd: new Date("2026-10-01"),
      status: "completed",
    })
    .returning({ id: ruleRuns.id });

  return async function makeAlerts(...scores: number[]) {
    const { customerId, accountId } = await makeCustomer(db);
    const txIds = await addTransactions(db, [
      ...scores.map((_, i) => ({
        accountId,
        direction: "in" as const,
        amount: "9700.00",
        at: `2026-09-0${i + 1}T10:00:00Z`,
        channel: "cash" as const,
      })),
      { accountId, direction: "out", amount: "50.00", at: "2026-09-20T10:00:00Z" },
    ]);
    const rows = await db
      .insert(alerts)
      .values(
        scores.map((score, i) => ({
          ruleId: rule!.id,
          ruleVersion: 1,
          runId: run!.id,
          customerId,
          score,
          dedupeKey: `${dedupePrefix}:${customerId}:${i}`,
          periodStart: new Date(`2026-09-0${i + 1}T10:00:00Z`),
          periodEnd: new Date(`2026-09-0${i + 1}T10:00:00Z`),
          evidence: { summary: `Alert ${i}`, metrics: {}, params: {}, transactionCount: 1 },
        })),
      )
      .returning({ id: alerts.id });
    const ids = rows.map((r) => r.id);
    await db
      .insert(alertTransactions)
      .values(ids.map((alertId, i) => ({ alertId, transactionId: txIds[i]! })));
    return { customerId, ids };
  };
}

// Puts alerts "in review" with the signed-in analyst as owner, the state an alert held before
// Assign began opening cases (M9d); the SAR-from-alerts path still starts from it.
export async function claim(db: DbOrTx, who: Agent, ...ids: number[]) {
  const me = await who.get("/api/auth/me");
  expect(me.status).toBe(200);
  const userId = (me.body as { user: { id: number } }).user.id;
  for (const id of ids) {
    await db
      .update(alerts)
      .set({ status: "in_review", assigneeId: userId })
      .where(eq(alerts.id, id));
  }
}

// Writes and files a SAR, then returns it.
export async function fileSar(
  who: Agent,
  customerId: number,
  options: { alertIds?: number[]; destination?: "me" | "queue"; priority?: string } = {},
) {
  const draft = await who.post("/api/sars").send({ customerId, alertIds: options.alertIds ?? [] });
  expect(draft.status, JSON.stringify(draft.body)).toBeLessThan(300);
  const filed = await who.post(`/api/sars/${draft.body.id}/submit`).send({
    version: draft.body.version,
    sections: SAR_SECTIONS,
    priority: options.priority ?? "medium",
    destination: options.destination ?? "me",
  });
  expect(filed.status, JSON.stringify(filed.body)).toBe(200);
  return filed.body as SarDetail;
}

// Takes owned alerts through a SAR to an open case and returns the case.
export async function openCase(who: Agent, customerId: number, alertIds: number[]) {
  const sar = await fileSar(who, customerId, { alertIds });
  const res = await who.post(`/api/sars/${sar.id}/open-case`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as CaseDetail;
}

export const REVIEW_PERIOD = { periodFrom: "2026-09-01", periodTo: "2026-09-30" };

// Completes all four investigation steps of a started case and returns the investigation.
export async function investigate(
  who: Agent,
  caseId: number,
  outcome: InvestigationOutcome = "close_after_review",
) {
  const url = `/api/cases/${caseId}/investigation`;
  let version: string | null = (await who.get(url)).body.version;
  const put = async (step: string, body: object) => {
    const res = await who.put(`${url}/${step}`).send(body);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    version = res.body.version;
    return res.body as Investigation;
  };
  await put("scope", { version, sarSummary: SAR_SECTIONS.summary, ...REVIEW_PERIOD });
  await put("red-flags/no_economic_purpose", { decision: "confirmed" });
  await put("analysis", { version, analysis: "Cash arrives in regular amounts and stays." });
  return put("decision", {
    version,
    outcome,
    rationale: "The evidence in the period supports this outcome.",
  });
}

// Investigates a started case and sends it to QA.
export async function submitCase(who: Agent, caseId: number, outcome?: InvestigationOutcome) {
  const { version } = await investigate(who, caseId, outcome);
  const res = await who.post(`/api/cases/${caseId}/submit`).send({ version });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as CaseDetail;
}
