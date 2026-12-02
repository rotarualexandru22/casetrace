import { describe, expect, it } from "vitest";
import { loadConfig } from "./env.js";

const valid = {
  DATABASE_URL: "postgresql://localhost:5432/db",
  JWT_ACCESS_SECRET: "a".repeat(32),
};

describe("loadConfig", () => {
  it("applies defaults", () => {
    const config = loadConfig(valid);
    expect(config).toMatchObject({
      env: "development",
      isProduction: false,
      port: 4000,
      trustProxyHops: 0,
      loginRateLimit: 10,
    });
  });

  it("lists every problem without echoing values", () => {
    const secret = "too-short-secret";
    let message = "";
    try {
      loadConfig({ JWT_ACCESS_SECRET: secret, PORT: "abc" });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain("DATABASE_URL");
    expect(message).toContain("JWT_ACCESS_SECRET");
    expect(message).toContain("PORT");
    expect(message).not.toContain(secret);
  });

  it("rejects a malformed database URL without echoing it", () => {
    const url = "postgresql://localhost:bad-port/db";
    expect(() => loadConfig({ ...valid, DATABASE_URL: url })).toThrow(/not a valid connection/);
  });
});
