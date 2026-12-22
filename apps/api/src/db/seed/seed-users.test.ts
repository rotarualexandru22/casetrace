import { eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createTestApp, ROLE_EMAILS, signedInAgent, type TestApp } from "../../test/test-app.js";
import { users } from "../schema.js";
import { getSeedPasswords, seedUsers } from "./seed-users.js";

describe("getSeedPasswords", () => {
  const demo = "public-demo-password";
  const admin = "private-admin-password";

  it("returns both passwords", () => {
    expect(getSeedPasswords({ DEMO_USER_PASSWORD: demo, ADMIN_USER_PASSWORD: admin })).toEqual({
      demo,
      admin,
    });
  });

  it("rejects a missing, short or shared admin password", () => {
    expect(() => getSeedPasswords({ DEMO_USER_PASSWORD: demo })).toThrow(/ADMIN_USER_PASSWORD/);
    expect(() =>
      getSeedPasswords({ DEMO_USER_PASSWORD: demo, ADMIN_USER_PASSWORD: "short" }),
    ).toThrow(/at least 12/);
    expect(() => getSeedPasswords({ DEMO_USER_PASSWORD: demo, ADMIN_USER_PASSWORD: demo })).toThrow(
      /must differ/,
    );
  });
});

describe("seeded accounts", () => {
  let test: TestApp;
  beforeAll(() => {
    test = createTestApp();
  });
  afterAll(() => test.close());

  it("does not let the public demo password open the admin account", async () => {
    const login = (email: string) =>
      request(test.app)
        .post("/api/auth/login")
        .send({ email, password: inject("demoPassword") });
    expect((await login(ROLE_EMAILS.analyst)).status).toBe(200);
    expect((await login(ROLE_EMAILS.qa)).status).toBe(200);
    expect((await login(ROLE_EMAILS.admin)).status).toBe(401);
  });

  it("ends admin sessions when seeding again and keeps the others", async () => {
    const admin = await signedInAgent(test.app, ROLE_EMAILS.admin);
    const analyst = await signedInAgent(test.app, ROLE_EMAILS.analyst);
    await seedUsers(test.ctx.db, { demo: inject("demoPassword"), admin: inject("adminPassword") });

    expect((await admin.post("/api/auth/refresh")).status).toBe(401);
    expect((await analyst.post("/api/auth/refresh")).status).toBe(200);
    const [row] = await test.ctx.db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.email, ROLE_EMAILS.admin));
    expect(row?.role).toBe("admin");
  });
});
