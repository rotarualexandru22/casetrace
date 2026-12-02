import { describe, expect, it } from "vitest";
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
});
