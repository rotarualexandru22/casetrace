import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

// Reads DATABASE_URL and fails fast with a clear message when it is missing.
export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Add it to .env in the project root.");
  }
  return url;
}

// Creates a connection pool and a Drizzle instance that maps camelCase keys to snake_case columns.
export function createDb(connectionString: string = getDatabaseUrl()) {
  const pool = new pg.Pool({ connectionString });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  return { db, pool };
}

export type Db = ReturnType<typeof createDb>["db"];
