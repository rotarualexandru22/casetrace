import { and, desc, eq } from "drizzle-orm";
import { SignJWT } from "jose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inject } from "vitest";
import { auditLog, users } from "../../db/schema.js";
import { hashPassword } from "./password.js";
import {
  cookieValue,
  createTestApp,
  ROLE_EMAILS,
  signedInAgent,
  type TestApp,
} from "../../test/test-app.js";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "./cookies.js";

describe("auth", () => {
  let t: TestApp;

  beforeAll(() => {
    t = createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  describe("POST /api/auth/login", () => {
    it("signs in, returns the user and sets httpOnly cookies", async () => {
      const res = await request(t.app)
        .post("/api/auth/login")
        .send({ email: ROLE_EMAILS.analyst, password: inject("demoPassword") });

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ email: ROLE_EMAILS.analyst, role: "analyst" });
      expect(res.body.user).not.toHaveProperty("passwordHash");

      const cookies = res.headers["set-cookie"] as unknown as string[];
      const access = cookies.find((c) => c.startsWith(`${ACCESS_COOKIE}=`));
      const refresh = cookies.find((c) => c.startsWith(`${REFRESH_COOKIE}=`));
      expect(access).toMatch(/HttpOnly/);
      expect(access).toMatch(/Path=\/api/);
      expect(access).toMatch(/SameSite=Lax/);
      expect(refresh).toMatch(/HttpOnly/);
      expect(refresh).toMatch(/Path=\/api\/auth/);
      expect(refresh).toMatch(/SameSite=Strict/);
    });

    it("accepts the email in any letter case", async () => {
      const res = await request(t.app)
        .post("/api/auth/login")
        .send({ email: ROLE_EMAILS.qa.toUpperCase(), password: inject("demoPassword") });
      expect(res.status).toBe(200);
    });

    it("rejects a wrong password with a generic message and audits it", async () => {
      const res = await request(t.app)
        .post("/api/auth/login")
        .send({ email: ROLE_EMAILS.admin, password: "definitely-wrong" });

      expect(res.status).toBe(401);
      expect(res.body.error).toEqual({
        code: "invalid_credentials",
        message: "Invalid email or password.",
      });
      expect(res.headers["set-cookie"]).toBeUndefined();

      const [entry] = await t.ctx.db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, "auth.login_failed"))
        .orderBy(desc(auditLog.id))
        .limit(1);
      expect(entry?.actorId).toBeNull();
      expect(entry?.after).toEqual({ email: ROLE_EMAILS.admin });
    });

    it("gives an unknown email the same answer as a wrong password", async () => {
      const res = await request(t.app)
        .post("/api/auth/login")
        .send({ email: "nobody@example.com", password: "whatever-password" });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("invalid_credentials");
    });

    it("rejects a deactivated user", async () => {
      const email = "inactive@example.com";
      await t.ctx.db.insert(users).values({
        email,
        name: "Inactive User",
        role: "analyst",
        isActive: false,
        passwordHash: await hashPassword(inject("demoPassword")),
      });
      const res = await request(t.app)
        .post("/api/auth/login")
        .send({ email, password: inject("demoPassword") });
      expect(res.status).toBe(401);
    });

    it("validates the request body", async () => {
      const res = await request(t.app)
        .post("/api/auth/login")
        .send({ email: "not-an-email", password: "" });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("validation_error");
      expect(res.body.error.details).toHaveProperty("email");
    });

    it("rejects a malformed JSON body", async () => {
      const res = await request(t.app)
        .post("/api/auth/login")
        .set("Content-Type", "application/json")
        .send("{not json");
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("bad_request");
    });
  });

  describe("GET /api/auth/me", () => {
    it("returns the signed-in user", async () => {
      const agent = await signedInAgent(t.app, ROLE_EMAILS.admin);
      const res = await agent.get("/api/auth/me");
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ email: ROLE_EMAILS.admin, role: "admin" });
    });

    it("returns 401 without a session", async () => {
      const res = await request(t.app).get("/api/auth/me");
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("unauthenticated");
    });

    it("accepts a Bearer token for API clients", async () => {
      const login = await request(t.app)
        .post("/api/auth/login")
        .send({ email: ROLE_EMAILS.analyst, password: inject("demoPassword") });
      const token = cookieValue(login.headers["set-cookie"], ACCESS_COOKIE);
      const res = await request(t.app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
    });

    it("returns token_expired for an expired access token", async () => {
      const [analyst] = await t.ctx.db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, ROLE_EMAILS.analyst));
      const expired = await new SignJWT({ role: "analyst" })
        .setProtectedHeader({ alg: "HS256" })
        .setSubject(String(analyst?.id))
        .setIssuer("casetrace-api")
        .setAudience("casetrace-web")
        .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
        .sign(t.ctx.config.jwtAccessSecret);

      const res = await request(t.app)
        .get("/api/auth/me")
        .set("Cookie", `${ACCESS_COOKIE}=${expired}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("token_expired");
    });

    it("rejects a token signed with another secret", async () => {
      const forged = await new SignJWT({ role: "admin" })
        .setProtectedHeader({ alg: "HS256" })
        .setSubject("1")
        .setIssuer("casetrace-api")
        .setAudience("casetrace-web")
        .setExpirationTime("15m")
        .sign(new TextEncoder().encode("x".repeat(48)));

      const res = await request(t.app)
        .get("/api/auth/me")
        .set("Cookie", `${ACCESS_COOKIE}=${forged}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("invalid_token");
    });
  });

  describe("POST /api/auth/refresh", () => {
    it("rotates the refresh token and issues a new access token", async () => {
      const login = await request(t.app)
        .post("/api/auth/login")
        .send({ email: ROLE_EMAILS.qa, password: inject("demoPassword") });
      const firstRefresh = cookieValue(login.headers["set-cookie"], REFRESH_COOKIE);

      const res = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${firstRefresh}`);

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(ROLE_EMAILS.qa);
      const secondRefresh = cookieValue(res.headers["set-cookie"], REFRESH_COOKIE);
      expect(secondRefresh).toBeDefined();
      expect(secondRefresh).not.toBe(firstRefresh);
      expect(cookieValue(res.headers["set-cookie"], ACCESS_COOKIE)).toBeDefined();
    });

    it("detects reuse of a rotated token and ends the whole session", async () => {
      const login = await request(t.app)
        .post("/api/auth/login")
        .send({ email: ROLE_EMAILS.analyst2, password: inject("demoPassword") });
      const stolen = cookieValue(login.headers["set-cookie"], REFRESH_COOKIE);

      const rotated = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${stolen}`);
      const current = cookieValue(rotated.headers["set-cookie"], REFRESH_COOKIE);

      const reuse = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${stolen}`);
      expect(reuse.status).toBe(401);
      expect(reuse.body.error.code).toBe("invalid_refresh_token");

      const afterReuse = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${current}`);
      expect(afterReuse.status).toBe(401);

      const [entry] = await t.ctx.db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.action, "auth.refresh_reuse_detected")))
        .orderBy(desc(auditLog.id))
        .limit(1);
      expect(entry).toBeDefined();
    });

    it("returns 401 without a refresh cookie", async () => {
      const res = await request(t.app).post("/api/auth/refresh");
      expect(res.status).toBe(401);
    });
  });

  describe("POST /api/auth/logout", () => {
    it("clears the cookies and revokes the refresh token", async () => {
      const login = await request(t.app)
        .post("/api/auth/login")
        .send({ email: ROLE_EMAILS.admin, password: inject("demoPassword") });
      const refresh = cookieValue(login.headers["set-cookie"], REFRESH_COOKIE);

      const res = await request(t.app)
        .post("/api/auth/logout")
        .set("Cookie", `${REFRESH_COOKIE}=${refresh}`);
      expect(res.status).toBe(204);
      expect(cookieValue(res.headers["set-cookie"], REFRESH_COOKIE)).toBe("");

      const again = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${refresh}`);
      expect(again.status).toBe(401);
    });
  });

  describe("login rate limit", () => {
    it("returns 429 after too many attempts", async () => {
      const limited = createTestApp({ LOGIN_RATE_LIMIT: "3" });
      try {
        const attempt = () =>
          request(limited.app)
            .post("/api/auth/login")
            .send({ email: ROLE_EMAILS.admin, password: "wrong-password" });
        for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
        const blocked = await attempt();
        expect(blocked.status).toBe(429);
        expect(blocked.body.error.code).toBe("rate_limited");
      } finally {
        await limited.close();
      }
    });
  });
});
