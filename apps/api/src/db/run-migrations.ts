import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Db } from "./client.js";

const migrationsFolder = fileURLToPath(new URL("./migrations", import.meta.url));

// Applies every migration that has not run yet; already applied ones are skipped.
export async function runMigrations(db: Db): Promise<void> {
  await migrate(db, { migrationsFolder });
}
