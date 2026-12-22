import { randomBytes } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { inject } from "vitest";
import { createApp } from "../app.js";
import { loadConfig } from "../config/env.js";
import { createDb } from "../db/client.js";
import { DEMO_USERS } from "../db/seed/seed-users.js";
import type { AppContext } from "../types/app-context.js";
import { createLogger } from "../utils/logger.js";

// A random signing secret per test process; never a fixed value in the repository.
const TEST_JWT_SECRET = randomBytes(48).toString("base64url");

export interface TestApp {
  app: Express;
  ctx: AppContext;
  close: () => Promise<void>;
}

// Builds the real app against the test database; overrides tweak environment values.
export function createTestApp(overrides: Record<string, string> = {}): TestApp {
  const config = loadConfig({
    NODE_ENV: "test",
    DATABASE_URL: inject("testDatabaseUrl"),
    JWT_ACCESS_SECRET: TEST_JWT_SECRET,
    LOGIN_RATE_LIMIT: "1000",
    ...overrides,
  });
  const { db, pool } = createDb(config.databaseUrl);
  const ctx: AppContext = { config, db, logger: createLogger(config) };
  return { app: createApp(ctx), ctx, close: () => pool.end() };
}

export const ROLE_EMAILS = {
  analyst: DEMO_USERS[0]?.email ?? "",
  analyst2: DEMO_USERS[1]?.email ?? "",
  qa: DEMO_USERS[2]?.email ?? "",
  admin: DEMO_USERS[3]?.email ?? "",
};

// Signs in through the API and returns an agent that keeps the auth cookies.
export async function signedInAgent(app: Express, email: string) {
  const agent = request.agent(app);
  const password = inject(email === ROLE_EMAILS.admin ? "adminPassword" : "demoPassword");
  const res = await agent.post("/api/auth/login").send({ email, password });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status}`);
  return agent;
}

// Reads one cookie's value from a Set-Cookie header.
export function cookieValue(setCookie: string[] | string | undefined, name: string) {
  const headers = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const header = headers.find((h) => h.startsWith(`${name}=`));
  return header?.split(";")[0]?.slice(name.length + 1);
}
