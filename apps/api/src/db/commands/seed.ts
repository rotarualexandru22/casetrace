import { createDb } from "../client.js";
import { getDatabaseUrl } from "../database-url.js";
import { assertLocalDatabase } from "../local-guard.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { seedDatabase } from "../seed/seed-database.js";

const url = getDatabaseUrl();
assertLocalDatabase(url, "seed");

const { db, pool } = createDb(url);
try {
  const summary = await seedDatabase(db, generateDataset());
  console.log("Seeded synthetic data:", summary);
} finally {
  await pool.end();
}
