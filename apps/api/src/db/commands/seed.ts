import { createDb } from "../client.js";
import { getDatabaseUrl } from "../database-url.js";
import { assertLocalDatabase } from "../local-guard.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { generateLinkData } from "../seed/link-data.js";
import { loadLinkData } from "../seed/link-loader.js";
import { loadReferrals } from "../seed/referrals.js";
import { seedDatabase } from "../seed/seed-database.js";
import { ensureRules } from "../../rules-engine/engine.js";
import { getDemoPassword, seedUsers } from "../seed/seed-users.js";

const url = getDatabaseUrl();
// Only the manual "Seed demo database" workflow sets this, to load the hosted demo once.
if (process.env.ALLOW_REMOTE_SEED !== "true") assertLocalDatabase(url, "seed");
const password = getDemoPassword();

const { db, pool } = createDb(url);
try {
  const dataset = generateDataset();
  const summary = await seedDatabase(db, dataset);
  const links = await loadLinkData(db, dataset, generateLinkData(dataset));
  const userCount = await seedUsers(db, password);
  await ensureRules(db);
  const referrals = await loadReferrals({ db });
  console.log("Seeded synthetic data:", { ...summary, links, users: userCount, referrals });
} finally {
  await pool.end();
}
