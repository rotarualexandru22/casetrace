import request from "supertest";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { FIXTURE } from "../../test/fixtures.js";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";

describe("/api/customers", () => {
  let t: TestApp;
  let agent: Awaited<ReturnType<typeof signedInAgent>>;
  const { historyId, quietId } = inject("fixtureIds");

  beforeAll(async () => {
    t = createTestApp();
    agent = await signedInAgent(t.app, ROLE_EMAILS.qa);
  });

  afterAll(async () => {
    await t.close();
  });

  it("requires authentication", async () => {
    expect((await request(t.app).get("/api/customers")).status).toBe(401);
  });

  it("paginates with totals", async () => {
    const res = await agent.get("/api/customers?country=LU&page=2&pageSize=1");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 2, pageSize: 1, total: 2, totalPages: 2 });
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].id).toBe(quietId);
  });

  it("returns money as a decimal string and dates as ISO strings", async () => {
    const res = await agent.get("/api/customers?pageSize=1");
    expect(res.body.data[0].expectedMonthlyVolume).toBe("5000.00");
    expect(res.body.data[0].onboardedAt).toBe("2020-01-01T00:00:00.000Z");
  });

  it("filters by type, country and risk rating", async () => {
    const res = await agent.get("/api/customers?type=business&country=LU&riskRating=low");
    expect(res.body.total).toBe(1);
    expect(res.body.data[0].name).toBe(FIXTURE.quietCustomer.name);
  });

  it("treats % and _ in the search literally", async () => {
    const literal = await agent.get(`/api/customers?search=${encodeURIComponent("100% Fixture_")}`);
    expect(literal.body.total).toBe(1);
    const wildcardOnly = await agent.get(`/api/customers?search=${encodeURIComponent("%")}`);
    expect(wildcardOnly.body.total).toBe(1);
  });

  it("rejects invalid query values", async () => {
    const res = await agent.get("/api/customers?pageSize=500&country=germany");
    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty("pageSize");
    expect(res.body.error.details).toHaveProperty("country");
  });

  it("returns one customer with accounts", async () => {
    const res = await agent.get(`/api/customers/${historyId}`);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe(FIXTURE.customerWithHistory.name);
    expect(res.body.accounts).toEqual([
      expect.objectContaining({ iban: "DE89370400440532013000", currency: "EUR" }),
    ]);
  });

  it.each(["999999", "abc", "-1"])("returns 404 for customer id %s", async (id) => {
    const res = await agent.get(`/api/customers/${id}`);
    expect(res.status).toBe(404);
  });
});
