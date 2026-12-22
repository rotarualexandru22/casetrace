import { createDb } from "../client.js";
import { getDatabaseUrl } from "../database-url.js";
import { assertLocalDatabase } from "../local-guard.js";
import { clearDemoHistory } from "../seed/demo-history.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { generateLinkData } from "../seed/link-data.js";
import { loadLinkData } from "../seed/link-loader.js";
import { loadReferrals } from "../seed/referrals.js";
import { seedDatabase } from "../seed/seed-database.js";
import { getSeedPasswords, seedUsers } from "../seed/seed-users.js";
import { defaultWindow } from "../../rules-engine/default-window.js";
import { ensureRules, runRules } from "../../rules-engine/engine.js";

// CLI entry point: npm run db:demo-reset. Puts the demo back to its starting state: synthetic data,
// linked customers, demo users, default rules, demo referrals, fresh alerts and a new audit trail.
const url = getDatabaseUrl();
// Only the manual "Reset demo database" workflow sets this, to reset the hosted demo.
if (process.env.ALLOW_REMOTE_DEMO_RESET !== "true") assertLocalDatabase(url, "reset the demo");
const passwords = getSeedPasswords();

const { db, pool } = createDb(url);
try {
  await clearDemoHistory(db);
  const dataset = generateDataset();
  const summary = await seedDatabase(db, dataset);
  const links = await loadLinkData(db, dataset, generateLinkData(dataset));
  const users = await seedUsers(db, passwords);
  await ensureRules(db);
  const referrals = await loadReferrals({ db });
  const run = await runRules(db, await defaultWindow(db), null);
  console.log("Demo reset:", { ...summary, links, users, referrals, alerts: run.alertsCreated });
} finally {
  await pool.end();
}
