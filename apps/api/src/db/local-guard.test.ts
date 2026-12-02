import { describe, expect, it } from "vitest";
import { parseDatabaseUrl } from "./database-url.js";
import { assertLocalDatabase } from "./local-guard.js";

describe("assertLocalDatabase", () => {
  it.each([
    "postgresql://localhost:5432/db",
    "postgresql://127.0.0.1:5432/db",
    "postgresql://[::1]:5432/db",
  ])("allows %s", (url) => {
    expect(() => assertLocalDatabase(url, "seed")).not.toThrow();
  });

  it("refuses a remote host", () => {
    expect(() => assertLocalDatabase("postgresql://db.example.com/db", "seed")).toThrow(
      /Refusing to seed/,
    );
  });

  it.each(["host", "hostaddr"])("refuses a %s parameter that overrides localhost", (key) => {
    expect(() =>
      assertLocalDatabase(`postgresql://localhost:5432/db?${key}=db.example.com`, "seed"),
    ).toThrow(/Refusing to seed/);
  });
});

describe("parseDatabaseUrl", () => {
  it("rejects a malformed URL without echoing it", () => {
    const malformed = "postgresql://localhost:not-a-port/db";
    try {
      parseDatabaseUrl(malformed);
      expect.unreachable("should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect(String((error as Error).message)).not.toContain(malformed);
      expect(Object.keys(error as object)).not.toContain("input");
    }
  });
});
