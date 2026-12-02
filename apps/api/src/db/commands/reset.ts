import { createDb, getDatabaseUrl } from "../client.js";
import { assertLocalDatabase } from "../local-guard.js";
import { runMigrations } from "../migrate.js";
import { dropAllTables } from "../reset.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { seedDatabase } from "../seed/seed-database.js";

const url = getDatabaseUrl();
assertLocalDatabase(url, "reset the database");

const { db, pool } = createDb(url);
try {
  await dropAllTables(db);
  await runMigrations(db);
  const summary = await seedDatabase(db, generateDataset());
  console.log("Database reset, migrated and seeded:", summary);
} finally {
  await pool.end();
}
