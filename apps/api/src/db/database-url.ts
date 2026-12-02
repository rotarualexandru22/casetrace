// Parses a connection string without ever echoing it, since it contains the password.
export function parseDatabaseUrl(connectionString: string): URL {
  try {
    return new URL(connectionString);
  } catch {
    throw new Error(
      "DATABASE_URL is not a valid connection string. Check that special characters in the password are percent-encoded.",
    );
  }
}

// Reads and validates DATABASE_URL, failing fast with a clear message.
export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Add it to .env in the project root.");
  }
  parseDatabaseUrl(url);
  return url;
}
