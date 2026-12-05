import { createDb } from "../client.js";
import { getDatabaseUrl } from "../database-url.js";
import { dropAllTables } from "../drop-schema.js";
import { assertLocalDatabase } from "../local-guard.js";
import { runMigrations } from "../run-migrations.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { loadReferrals } from "../seed/referrals.js";
import { seedDatabase } from "../seed/seed-database.js";
import { ensureRules } from "../../rules-engine/engine.js";
import { getDemoPassword, seedUsers } from "../seed/seed-users.js";

const url = getDatabaseUrl();
assertLocalDatabase(url, "reset the database");
const password = getDemoPassword();

const { db, pool } = createDb(url);
try {
  await dropAllTables(db);
  await runMigrations(db);
  const summary = await seedDatabase(db, generateDataset());
  const userCount = await seedUsers(db, password);
  await ensureRules(db);
  const referrals = await loadReferrals({ db });
  console.log("Database reset, migrated and seeded:", { ...summary, users: userCount, referrals });
} finally {
  await pool.end();
}
