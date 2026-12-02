import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { getDatabaseUrl } from "./database-url.js";
import * as schema from "./schema.js";

// Creates a connection pool and a Drizzle instance that maps camelCase keys to snake_case columns.
export function createDb(connectionString: string = getDatabaseUrl()) {
  const pool = new pg.Pool({ connectionString });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  return { db, pool };
}

export type Db = ReturnType<typeof createDb>["db"];

// A transaction handle, as passed to the callback of db.transaction().
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Repository functions accept either the pool-backed instance or an open transaction.
export type DbOrTx = Db | Tx;
