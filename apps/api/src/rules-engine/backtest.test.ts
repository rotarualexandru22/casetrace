import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createDb, type Db } from "../db/client.js";
import { runMigrations } from "../db/run-migrations.js";
import { generateDataset } from "../db/seed/generate-dataset.js";
import { seedDatabase } from "../db/seed/seed-database.js";
import { runRules } from "./engine.js";

const WINDOW = { from: new Date("2025-11-01T00:00:00Z"), to: new Date("2026-11-01T00:00:00Z") };

// Runs the engine over the full synthetic dataset in its own database and checks it against
// the hidden ground truth: every injected customer must be caught by the rule for its typology.
describe("rules engine on the synthetic dataset", () => {
  let admin: pg.Client;
  let db: Db;
  let pool: pg.Pool;
  let quotedName: string;

  beforeAll(async () => {
    const url = new URL(inject("testDatabaseUrl"));
    const name = `${url.pathname.slice(1)}_backtest`;
    admin = new pg.Client({ connectionString: url.toString() });
    await admin.connect();
    quotedName = admin.escapeIdentifier(name);
    await admin.query(`DROP DATABASE IF EXISTS ${quotedName} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${quotedName}`);
    url.pathname = `/${name}`;
    ({ db, pool } = createDb(url.toString()));
    await runMigrations(db);
    await seedDatabase(db, generateDataset());
  }, 120_000);

  afterAll(async () => {
    await pool.end();
    await admin.query(`DROP DATABASE IF EXISTS ${quotedName} WITH (FORCE)`);
    await admin.end();
  });

  it("catches every labelled customer with the matching rule, and a re-run adds nothing", async () => {
    const first = await runRules(db, WINDOW, null);
    expect(first.alertsCreated).toBeGreaterThan(0);

    const recall = await db.execute(sql`
      SELECT l.typology::text AS typology,
             COUNT(*) AS labelled,
             COUNT(*) FILTER (WHERE EXISTS (
               SELECT 1 FROM alerts a JOIN rules r ON r.id = a.rule_id
               WHERE a.customer_id = l.customer_id AND r.typology = l.typology)) AS caught
      FROM synthetic_labels l
      GROUP BY l.typology
      ORDER BY l.typology
    `);
    expect(recall.rows).toHaveLength(7);
    for (const row of recall.rows) {
      expect(Number(row.caught), String(row.typology)).toBe(Number(row.labelled));
    }

    const second = await runRules(db, WINDOW, null);
    expect(second.alertsCreated).toBe(0);
  }, 120_000);
});
