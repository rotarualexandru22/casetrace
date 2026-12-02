import { desc, eq, sql } from "drizzle-orm";
import { SignJWT, UnsecuredJWT } from "jose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { auditLog, refreshTokens, users } from "../../db/schema.js";
import {
  cookieValue,
  createTestApp,
  ROLE_EMAILS,
  signedInAgent,
  type TestApp,
} from "../../test/test-app.js";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "./cookies.js";
import { hashPassword } from "./password.js";
import { hashRefreshToken } from "./tokens.js";

describe("auth", () => {
  let t: TestApp;

  beforeAll(() => {
    t = createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  const login = (email: string, password = inject("demoPassword")) =>
    request(t.app).post("/api/auth/login").send({ email, password });

  // Creates a fresh active user, so tests that deactivate users never affect other tests.
  async function createUser(email: string) {
    const [row] = await t.ctx.db
      .insert(users)
      .values({
        email,
        name: "Temporary User",
        role: "analyst",
        passwordHash: await hashPassword(inject("demoPassword")),
      })
      .returning({ id: users.id });
    return row?.id ?? 0;
  }

  const deactivate = (id: number) =>
    t.ctx.db.update(users).set({ isActive: false }).where(eq(users.id, id));

  const userIdOf = async (email: string) => {
    const [row] = await t.ctx.db.select({ id: users.id }).from(users).where(eq(users.email, email));
    return row?.id ?? 0;
  };

  const latestAudit = async (action: string) => {
    const [entry] = await t.ctx.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, action))
      .orderBy(desc(auditLog.id))
      .limit(1);
    return entry;
  };

  // Builds a signed token with chosen claims, for testing verification rules.
  const token = (claims: {
    iss?: string;
    aud?: string;
    sid?: string;
    exp?: number;
    iat?: number;
  }) =>
    new SignJWT({ role: "analyst", ...(claims.sid !== undefined && { sid: claims.sid }) })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("1")
      .setIssuer(claims.iss ?? "casetrace-api")
      .setAudience(claims.aud ?? "casetrace-web")
      .setIssuedAt(claims.iat ?? Math.floor(Date.now() / 1000))
      .setExpirationTime(claims.exp ?? "15m")
      .sign(t.ctx.config.jwtAccessSecret);

  describe("POST /api/auth/login", () => {
    it("signs in, returns the user and sets httpOnly cookies", async () => {
      const res = await login(ROLE_EMAILS.analyst);

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ email: ROLE_EMAILS.analyst, role: "analyst" });
      expect(res.body.user).not.toHaveProperty("passwordHash");

      const cookies = res.headers["set-cookie"] as unknown as string[];
      const access = cookies.find((c) => c.startsWith(`${ACCESS_COOKIE}=`));
      const refresh = cookies.find((c) => c.startsWith(`${REFRESH_COOKIE}=`));
      expect(access).toMatch(/HttpOnly/);
      expect(access).toMatch(/Path=\/api;/);
      expect(access).toMatch(/SameSite=Lax/);
      expect(access).not.toMatch(/Secure/);
      expect(refresh).toMatch(/HttpOnly/);
      expect(refresh).toMatch(/Path=\/api\/auth/);
      expect(refresh).toMatch(/SameSite=Strict/);
    });

    it("marks cookies Secure in production", async () => {
      const prod = createTestApp({ NODE_ENV: "production" });
      try {
        const res = await request(prod.app)
          .post("/api/auth/login")
          .send({ email: ROLE_EMAILS.analyst, password: inject("demoPassword") });
        const cookies = res.headers["set-cookie"] as unknown as string[];
        expect(cookies).toHaveLength(2);
        for (const cookie of cookies) expect(cookie).toMatch(/Secure/);
      } finally {
        await prod.close();
      }
    });

    it("accepts the email in any letter case", async () => {
      expect((await login(ROLE_EMAILS.qa.toUpperCase())).status).toBe(200);
    });

    it("rejects a wrong password with a generic message and audits it", async () => {
      const res = await login(ROLE_EMAILS.admin, "definitely-wrong");

      expect(res.status).toBe(401);
      expect(res.body.error).toEqual({
        code: "invalid_credentials",
        message: "Invalid email or password.",
      });
      expect(res.headers["set-cookie"]).toBeUndefined();

      const entry = await latestAudit("auth.login_failed");
      expect(entry?.actorId).toBeNull();
      expect(entry?.entityId).toBe(String(await userIdOf(ROLE_EMAILS.admin)));
    });

    it("gives an unknown email the same answer and stores nothing it typed", async () => {
      const typed = "nobody-at-all@example.com";
      const res = await login(typed, "whatever-password");
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("invalid_credentials");

      const entry = await latestAudit("auth.login_failed");
      expect(entry?.entityId).toBeNull();
      expect(JSON.stringify(entry)).not.toContain(typed);
    });

    it("rejects a deactivated user", async () => {
      const email = "inactive-login@example.com";
      await deactivate(await createUser(email));
      expect((await login(email)).status).toBe(401);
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

    it("accepts a Bearer token, which wins over a stale cookie", async () => {
      const res = await login(ROLE_EMAILS.analyst);
      const access = cookieValue(res.headers["set-cookie"], ACCESS_COOKIE);
      const me = await request(t.app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${access}`)
        .set("Cookie", `${ACCESS_COOKIE}=stale-value`);
      expect(me.status).toBe(200);
    });

    it("returns token_expired for an expired access token", async () => {
      const now = Math.floor(Date.now() / 1000);
      const expired = await token({ sid: "s", iat: now - 3600, exp: now - 60 });
      const res = await request(t.app)
        .get("/api/auth/me")
        .set("Cookie", `${ACCESS_COOKIE}=${expired}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("token_expired");
    });

    it.each([
      [
        "another secret",
        () =>
          new SignJWT({ role: "admin", sid: "s" })
            .setProtectedHeader({ alg: "HS256" })
            .setSubject("1")
            .setIssuer("casetrace-api")
            .setAudience("casetrace-web")
            .setIssuedAt()
            .setExpirationTime("15m")
            .sign(new TextEncoder().encode("x".repeat(48))),
      ],
      ["a wrong issuer", () => token({ sid: "s", iss: "someone-else" })],
      ["a wrong audience", () => token({ sid: "s", aud: "someone-else" })],
      ["no session id", () => token({})],
      [
        "alg none",
        () =>
          Promise.resolve(
            new UnsecuredJWT({ role: "admin", sid: "s" })
              .setSubject("1")
              .setIssuer("casetrace-api")
              .setAudience("casetrace-web")
              .setIssuedAt()
              .setExpirationTime("15m")
              .encode(),
          ),
      ],
    ])("rejects a token with %s", async (_label, make) => {
      const res = await request(t.app)
        .get("/api/auth/me")
        .set("Cookie", `${ACCESS_COOKIE}=${await make()}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("invalid_token");
    });

    it("rejects a still-valid access token once the user is deactivated", async () => {
      const email = "deactivated-mid-session@example.com";
      const id = await createUser(email);
      const agent = await signedInAgent(t.app, email);
      expect((await agent.get("/api/auth/me")).status).toBe(200);
      await deactivate(id);
      expect((await agent.get("/api/auth/me")).status).toBe(401);
    });
  });

  describe("POST /api/auth/refresh", () => {
    it("rotates the refresh token without extending the session", async () => {
      const res1 = await login(ROLE_EMAILS.qa);
      const firstRefresh = cookieValue(res1.headers["set-cookie"], REFRESH_COOKIE) ?? "";

      const res2 = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${firstRefresh}`);

      expect(res2.status).toBe(200);
      expect(res2.body.user.email).toBe(ROLE_EMAILS.qa);
      const secondRefresh = cookieValue(res2.headers["set-cookie"], REFRESH_COOKIE) ?? "";
      expect(secondRefresh).not.toBe(firstRefresh);
      expect(cookieValue(res2.headers["set-cookie"], ACCESS_COOKIE)).toBeDefined();

      const expiries = await t.ctx.db
        .select({ expiresAt: refreshTokens.expiresAt })
        .from(refreshTokens)
        .where(
          sql`${refreshTokens.tokenHash} in (${hashRefreshToken(firstRefresh)}, ${hashRefreshToken(secondRefresh)})`,
        );
      expect(expiries).toHaveLength(2);
      expect(expiries[0]?.expiresAt.getTime()).toBe(expiries[1]?.expiresAt.getTime());
    });

    it("treats two refreshes at the same moment as two tabs, not as theft", async () => {
      const res = await login(ROLE_EMAILS.analyst2);
      const shared = cookieValue(res.headers["set-cookie"], REFRESH_COOKIE);
      const refresh = () =>
        request(t.app).post("/api/auth/refresh").set("Cookie", `${REFRESH_COOKIE}=${shared}`);

      const results = await Promise.all([refresh(), refresh()]);
      const statuses = results.map((r) => r.status).sort();
      expect(statuses).toEqual([200, 409]);

      const winner = results.find((r) => r.status === 200);
      const loser = results.find((r) => r.status === 409);
      expect(loser?.headers["set-cookie"]).toBeUndefined();
      const next = cookieValue(winner?.headers["set-cookie"], REFRESH_COOKIE);
      const again = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${next}`);
      expect(again.status).toBe(200);
    });

    it("detects reuse of an old rotated token and ends the whole session", async () => {
      const res = await login(ROLE_EMAILS.analyst2);
      const stolen = cookieValue(res.headers["set-cookie"], REFRESH_COOKIE) ?? "";
      const access = cookieValue(res.headers["set-cookie"], ACCESS_COOKIE);

      const rotated = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${stolen}`);
      const current = cookieValue(rotated.headers["set-cookie"], REFRESH_COOKIE);

      // Move the rotation out of the parallel-request grace window.
      await t.ctx.db
        .update(refreshTokens)
        .set({ revokedAt: new Date(Date.now() - 60_000) })
        .where(eq(refreshTokens.tokenHash, hashRefreshToken(stolen)));

      const reuse = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${stolen}`);
      expect(reuse.status).toBe(401);
      expect(reuse.body.error.code).toBe("invalid_refresh_token");

      const afterReuse = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${current}`);
      expect(afterReuse.status).toBe(401);
      const me = await request(t.app).get("/api/auth/me").set("Authorization", `Bearer ${access}`);
      expect(me.status).toBe(401);
      expect(await latestAudit("auth.refresh_reuse_detected")).toBeDefined();
    });

    it("rejects an expired refresh token", async () => {
      const res = await login(ROLE_EMAILS.qa);
      const refresh = cookieValue(res.headers["set-cookie"], REFRESH_COOKIE) ?? "";
      await t.ctx.db
        .update(refreshTokens)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(refreshTokens.tokenHash, hashRefreshToken(refresh)));
      const again = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${refresh}`);
      expect(again.status).toBe(401);
    });

    it("ends the session and audits it when the user was deactivated", async () => {
      const email = "deactivated-refresh@example.com";
      const id = await createUser(email);
      const res = await login(email);
      const refresh = cookieValue(res.headers["set-cookie"], REFRESH_COOKIE);
      await deactivate(id);

      const again = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${refresh}`);
      expect(again.status).toBe(401);
      const entry = await latestAudit("auth.session_revoked");
      expect(entry?.entityId).toBe(String(id));
    });

    it("returns 401 without a refresh cookie", async () => {
      expect((await request(t.app).post("/api/auth/refresh")).status).toBe(401);
    });
  });

  describe("POST /api/auth/logout", () => {
    it("clears the cookies and ends the session at once", async () => {
      const res = await login(ROLE_EMAILS.admin);
      const refresh = cookieValue(res.headers["set-cookie"], REFRESH_COOKIE);
      const access = cookieValue(res.headers["set-cookie"], ACCESS_COOKIE);

      const out = await request(t.app)
        .post("/api/auth/logout")
        .set("Cookie", `${REFRESH_COOKIE}=${refresh}`);
      expect(out.status).toBe(204);
      expect(cookieValue(out.headers["set-cookie"], REFRESH_COOKIE)).toBe("");

      const again = await request(t.app)
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE}=${refresh}`);
      expect(again.status).toBe(401);
      const me = await request(t.app).get("/api/auth/me").set("Authorization", `Bearer ${access}`);
      expect(me.status).toBe(401);
    });
  });

  describe("login rate limit", () => {
    it("limits attempts per account and leaves other accounts alone", async () => {
      const limited = createTestApp({ LOGIN_RATE_LIMIT: "3" });
      try {
        const attempt = (email: string) =>
          request(limited.app).post("/api/auth/login").send({ email, password: "wrong-password" });
        for (let i = 0; i < 3; i++) expect((await attempt(ROLE_EMAILS.admin)).status).toBe(401);
        const blocked = await attempt(ROLE_EMAILS.admin.toUpperCase());
        expect(blocked.status).toBe(429);
        expect(blocked.body.error.code).toBe("rate_limited");
        expect((await attempt(ROLE_EMAILS.qa)).status).toBe(401);
      } finally {
        await limited.close();
      }
    });
  });
});
