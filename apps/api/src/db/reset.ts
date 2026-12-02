import { sql } from "drizzle-orm";
import type { Db } from "./client.js";

// Drops every table, type and the migration history, leaving an empty public schema.
export async function dropAllTables(db: Db): Promise<void> {
  await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
  await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
  await db.execute(sql`CREATE SCHEMA public`);
}
