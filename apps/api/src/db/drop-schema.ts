import { sql } from "drizzle-orm";
import type { Db } from "./client.js";

// Drops every table, type and the migration history in one transaction, leaving an empty public schema.
export async function dropAllTables(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
    await tx.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
    await tx.execute(sql`CREATE SCHEMA public`);
  });
}
