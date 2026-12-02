import { createDb } from "../client.js";
import { getDatabaseUrl } from "../database-url.js";
import { assertLocalDatabase } from "../local-guard.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { seedDatabase } from "../seed/seed-database.js";
import { getDemoPassword, seedUsers } from "../seed/seed-users.js";

const url = getDatabaseUrl();
// Only the manual "Seed demo database" workflow sets this, to load the hosted demo once.
if (process.env.ALLOW_REMOTE_SEED !== "true") assertLocalDatabase(url, "seed");
const password = getDemoPassword();

const url = getDatabaseUrl();
assertLocalDatabase(url, "seed");

const { db, pool } = createDb(url);
try {
  const summary = await seedDatabase(db, generateDataset());
  const userCount = await seedUsers(db, password);
  console.log("Seeded synthetic data:", { ...summary, users: userCount });
  console.log("Seeded synthetic data:", summary);
} finally {
  await pool.end();
}
