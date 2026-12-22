import { createDb } from "../client.js";
import { getDatabaseUrl } from "../database-url.js";
import { assertLocalDatabase } from "../local-guard.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { generateLinkData } from "../seed/link-data.js";
import { loadLinkData } from "../seed/link-loader.js";
import { loadReferrals } from "../seed/referrals.js";
import { seedDatabase } from "../seed/seed-database.js";
import { ensureRules } from "../../rules-engine/engine.js";
import { getSeedPasswords, seedUsers } from "../seed/seed-users.js";

const url = getDatabaseUrl();
assertLocalDatabase(url, "seed");
const passwords = getSeedPasswords();

const { db, pool } = createDb(url);
try {
  const dataset = generateDataset();
  const summary = await seedDatabase(db, dataset);
  const links = await loadLinkData(db, dataset, generateLinkData(dataset));
  const userCount = await seedUsers(db, passwords);
  await ensureRules(db);
  const referrals = await loadReferrals({ db });
  console.log("Seeded synthetic data:", { ...summary, links, users: userCount, referrals });
} finally {
  await pool.end();
}
