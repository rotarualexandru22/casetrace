import request from "supertest";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { FIXTURE_DAY_MS, FIXTURE_START } from "../../test/fixtures.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";

interface TransactionBody {
  id: number;
  bookedAt: string;
  channel: string;
  amount: string;
  counterparty: { name: string } | null;
}

const day = (n: number) => new Date(FIXTURE_START.getTime() + n * FIXTURE_DAY_MS).toISOString();

describe("GET /api/customers/:customerId/transactions", () => {
  let t: TestApp;
  let agent: Awaited<ReturnType<typeof signedInAgent>>;
  const { historyId, quietId } = inject("fixtureIds");
  const url = `/api/customers/${historyId}/transactions`;

  beforeAll(async () => {
    t = createTestApp();
    agent = await signedInAgent(t.app, ROLE_EMAILS.analyst);
  });

  afterAll(async () => {
    await t.close();
  });

  it("requires authentication", async () => {
    expect((await request(t.app).get(url)).status).toBe(401);
  });

  it("returns newest first, 25 per page by default", async () => {
    const res = await agent.get(url);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 25, total: 30, totalPages: 2 });
    const data = res.body.data as TransactionBody[];
    expect(data).toHaveLength(25);
    expect(data[0]?.bookedAt).toBe(day(29));
    const times = data.map((d) => d.bookedAt);
    expect(times).toEqual([...times].sort().reverse());
  });

  it("returns the remaining rows on the last page without overlap", async () => {
    const first = await agent.get(`${url}?pageSize=10&page=1`);
    const last = await agent.get(`${url}?pageSize=10&page=3`);
    expect(last.body.data).toHaveLength(10);
    const ids = new Set((first.body.data as TransactionBody[]).map((d) => d.id));
    expect((last.body.data as TransactionBody[]).some((d) => ids.has(d.id))).toBe(false);
  });

  it("filters by a date range with inclusive from and exclusive to", async () => {
    const res = await agent.get(`${url}?from=${day(0)}&to=${day(5)}`);
    expect(res.body.total).toBe(5);
  });

  it("filters by channel and combines filters", async () => {
    const cash = await agent.get(`${url}?channel=cash`);
    expect(cash.body.total).toBe(10);
    for (const tx of cash.body.data as TransactionBody[]) {
      expect(tx.channel).toBe("cash");
      expect(tx.counterparty).toBeNull();
    }
    const combined = await agent.get(
      `${url}?channel=card&direction=in&from=${day(0)}&to=${day(12)}`,
    );
    expect(combined.body.total).toBe(2);
  });

  it("includes the counterparty and keeps amounts exact", async () => {
    const res = await agent.get(`${url}?channel=transfer&pageSize=1`);
    const [tx] = res.body.data as TransactionBody[];
    expect(tx?.counterparty?.name).toBe("Fixture Shop GmbH");
    expect(tx?.amount).toMatch(/^\d+\.50$/);
  });

  it("only returns the requested customer's transactions", async () => {
    const res = await agent.get(`/api/customers/${quietId}/transactions`);
    expect(res.body.total).toBe(2);
  });

  it("rejects a range where from is not before to", async () => {
    const res = await agent.get(`${url}?from=${day(5)}&to=${day(5)}`);
    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty("from");
  });

  it("returns 404 for an unknown customer", async () => {
    const res = await agent.get("/api/customers/999999/transactions");
    expect(res.status).toBe(404);
  });
});
