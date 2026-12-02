const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

// Throws unless the connection string points to a database on this machine.
export function assertLocalDatabase(connectionString: string, action: string): void {
  const host = new URL(connectionString).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to ${action}: DATABASE_URL does not point to a local database.`);
  }
}
