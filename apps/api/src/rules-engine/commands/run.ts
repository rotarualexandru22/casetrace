import { createDb } from "../../db/client.js";
import { defaultWindow } from "../default-window.js";
import { runRules } from "../engine.js";

// CLI entry point: npm run rules:run (default window, run by the system rather than a user).
const { db, pool } = createDb();
try {
  const summary = await runRules(db, await defaultWindow(db), null);
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await pool.end();
}
