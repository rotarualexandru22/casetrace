import type { CaseDetail, SarDetail } from "@casetrace/shared";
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

export async function claim(who: Agent, ...ids: number[]) {
  for (const id of ids) expect((await who.post(`/api/alerts/${id}/assign`)).status).toBe(200);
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
