import { createDb } from "../client.js";
import { getDatabaseUrl } from "../database-url.js";
import { assertLocalDatabase } from "../local-guard.js";
import { loadReferrals } from "../seed/referrals.js";

const url = getDatabaseUrl();
// Only the manual "Load demo referrals" workflow sets this, to reach the hosted demo.
if (process.env.ALLOW_REMOTE_SEED !== "true") assertLocalDatabase(url, "load referrals into");

const { db, pool } = createDb(url);
try {
  console.log("Demo referrals added:", await loadReferrals({ db }));
} finally {
  await pool.end();
}
