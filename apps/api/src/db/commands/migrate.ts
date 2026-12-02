import { createDb } from "../client.js";
import { runMigrations } from "../migrate.js";

const { db, pool } = createDb();
try {
  await runMigrations(db);
  console.log("Migrations applied.");
} finally {
  await pool.end();
}
