import { createDb } from "../client.js";
import { runMigrations } from "../run-migrations.js";

const { db, pool } = createDb();
try {
  await runMigrations(db);
  console.log("Migrations applied.");
} finally {
  await pool.end();
}
