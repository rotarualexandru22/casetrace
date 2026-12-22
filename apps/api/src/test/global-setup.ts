import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";
import type { TestProject } from "vitest/node";
import { createDb } from "../db/client.js";
import { getDatabaseUrl, parseDatabaseUrl } from "../db/database-url.js";
import { assertLocalDatabase } from "../db/local-guard.js";
import { runMigrations } from "../db/run-migrations.js";
import { seedUsers } from "../db/seed/seed-users.js";
import { insertFixtures } from "./fixtures.js";

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
    demoPassword: string;
    adminPassword: string;
    fixtureIds: { historyId: number; quietId: number };
  }
}

const envFile = fileURLToPath(new URL("../../../../.env", import.meta.url));

// Creates a fresh, migrated test database next to the local one, and drops it afterwards.
export default async function setup(project: TestProject) {
  if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);

  const baseUrl = getDatabaseUrl();
  assertLocalDatabase(baseUrl, "create a test database");
  const testUrl = parseDatabaseUrl(baseUrl);
  const testDbName = `${testUrl.pathname.slice(1)}_test`;
  testUrl.pathname = `/${testDbName}`;

  const admin = new pg.Client({ connectionString: baseUrl });
  await admin.connect();
  const quotedName = admin.escapeIdentifier(testDbName);
  await admin.query(`DROP DATABASE IF EXISTS ${quotedName} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${quotedName}`);

  const { db, pool } = createDb(testUrl.toString());
  const demoPassword = randomBytes(18).toString("base64url");
  const adminPassword = randomBytes(18).toString("base64url");
  await runMigrations(db);
  await seedUsers(db, { demo: demoPassword, admin: adminPassword });
  const fixtureIds = await insertFixtures(db);
  await pool.end();

  project.provide("testDatabaseUrl", testUrl.toString());
  project.provide("demoPassword", demoPassword);
  project.provide("adminPassword", adminPassword);
  project.provide("fixtureIds", fixtureIds);

  return async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${quotedName} WITH (FORCE)`);
    await admin.end();
  };
}
