import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { getDatabaseUrl } from "./database-url.js";
import * as schema from "./schema.js";

// Called when an idle pooled connection fails, e.g. when a serverless database suspends.
export type IdleErrorHandler = (error: Error) => void;

const logIdleError: IdleErrorHandler = (error) => {
  console.error(`Idle database connection error: ${error.message}`);
};

// Creates a connection pool and a Drizzle instance that maps camelCase keys to snake_case columns.
// Without an error listener, a dropped idle connection would crash the whole process.
export function createDb(
  connectionString: string = getDatabaseUrl(),
  onIdleError: IdleErrorHandler = logIdleError,
) {
  const pool = new pg.Pool({ connectionString });
  pool.on("error", onIdleError);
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
