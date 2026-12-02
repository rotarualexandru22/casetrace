import { createDb } from "../client.js";
import { getDatabaseUrl } from "../database-url.js";
import { dropAllTables } from "../drop-schema.js";
import { assertLocalDatabase } from "../local-guard.js";
import { runMigrations } from "../run-migrations.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { seedDatabase } from "../seed/seed-database.js";
import { getDemoPassword, seedUsers } from "../seed/seed-users.js";

const url = getDatabaseUrl();
assertLocalDatabase(url, "reset the database");
const password = getDemoPassword();
import { assertLocalDatabase } from "../local-guard.js";
import { runMigrations } from "../run-migrations.js";
import { dropAllTables } from "../drop-schema.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { seedDatabase } from "../seed/seed-database.js";

const url = getDatabaseUrl();
assertLocalDatabase(url, "reset the database");

const { db, pool } = createDb(url);
try {
  await dropAllTables(db);
  await runMigrations(db);
  const summary = await seedDatabase(db, generateDataset());
  const userCount = await seedUsers(db, password);
  console.log("Database reset, migrated and seeded:", { ...summary, users: userCount });
  console.log("Database reset, migrated and seeded:", summary);
} finally {
  await pool.end();
}
