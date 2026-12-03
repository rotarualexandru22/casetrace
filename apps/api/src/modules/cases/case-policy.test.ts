import { describe, expect, it } from "vitest";
import { higherPriority, priorityForScore, slaDueAt } from "./case-policy.js";

describe("case policy", () => {
  it.each([
    [100, "high"],
    [80, "high"],
    [79, "medium"],
    [50, "medium"],
    [49, "low"],
    [0, "low"],
  ] as const)("score %i gives %s priority", (score, priority) => {
    expect(priorityForScore(score)).toBe(priority);
  });

  it("counts the due date from the opening date", () => {
    const opened = new Date("2026-01-01T09:00:00Z");
    expect(slaDueAt(opened, "high").toISOString()).toBe("2026-01-11T09:00:00.000Z");
    expect(slaDueAt(opened, "medium").toISOString()).toBe("2026-01-21T09:00:00.000Z");
    expect(slaDueAt(opened, "low").toISOString()).toBe("2026-01-31T09:00:00.000Z");
  });

  it("keeps the more urgent of two priorities", () => {
    expect(higherPriority("low", "high")).toBe("high");
    expect(higherPriority("medium", "low")).toBe("medium");
  });
});
