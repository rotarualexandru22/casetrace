import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";

describe("GET /api/users (role-based access)", () => {
  let t: TestApp;

  beforeAll(() => {
    t = createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it("returns 401 when signed out", async () => {
    expect((await request(t.app).get("/api/users")).status).toBe(401);
  });

  it.each(["analyst", "qa"] as const)("returns 403 for the %s role", async (role) => {
    const agent = await signedInAgent(t.app, ROLE_EMAILS[role]);
    const res = await agent.get("/api/users");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("forbidden");
  });

  it("lists users for admins without password hashes", async () => {
    const agent = await signedInAgent(t.app, ROLE_EMAILS.admin);
    const res = await agent.get("/api/users");
    expect(res.status).toBe(200);
    const emails = (res.body.data as { email: string }[]).map((u) => u.email);
    expect(emails).toEqual(expect.arrayContaining(Object.values(ROLE_EMAILS)));
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
    expect(JSON.stringify(res.body)).not.toContain("$argon2");
  });
});
