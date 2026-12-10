import { createDb } from "../client.js";
import { getDatabaseUrl } from "../database-url.js";
import { assertLocalDatabase } from "../local-guard.js";
import { generateDataset } from "../seed/generate-dataset.js";
import { generateLinkData } from "../seed/link-data.js";
import { loadLinkData } from "../seed/link-loader.js";

const url = getDatabaseUrl();
// Only the manual "Load link data" workflow sets this, to reach the hosted demo.
if (process.env.ALLOW_REMOTE_SEED !== "true") assertLocalDatabase(url, "load link data into");

const { db, pool } = createDb(url);
try {
  const dataset = generateDataset();
  console.log("Link data added:", await loadLinkData(db, dataset, generateLinkData(dataset)));
} finally {
  await pool.end();
}
