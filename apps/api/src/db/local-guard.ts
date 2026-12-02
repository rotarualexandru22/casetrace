import { parseDatabaseUrl } from "./database-url.js";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Query parameters that make the pg driver connect somewhere other than the URL's hostname.
const HOST_OVERRIDES = ["host", "hostaddr"];

// Throws unless the connection string points to a database on this machine.
export function assertLocalDatabase(connectionString: string, action: string): void {
  const url = parseDatabaseUrl(connectionString);
  const overridesHost = HOST_OVERRIDES.some((key) => url.searchParams.has(key));
  if (overridesHost || !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing to ${action}: DATABASE_URL does not point to a local database.`);
  }
}
