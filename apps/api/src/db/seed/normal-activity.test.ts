import { describe, expect, it } from "vitest";
import { createContext } from "./context.js";
import { splitCents } from "./normal-activity.js";

describe("splitCents", () => {
  const ctx = createContext(1, new Date("2026-01-01T00:00:00Z"), new Date("2026-02-01T00:00:00Z"));

  it.each([
    [100_000, 1],
    [100_000, 7],
    [999_999, 20],
    [1_234_567, 3],
  ])("splits %i cents into %i parts that add up exactly", (total, parts) => {
    const amounts = splitCents(ctx, total, parts);
    expect(amounts).toHaveLength(parts);
    expect(amounts.reduce((a, b) => a + b, 0)).toBe(total);
    for (const amount of amounts) {
      expect(Number.isInteger(amount)).toBe(true);
      expect(amount).toBeGreaterThan(0);
    }
  });
});
