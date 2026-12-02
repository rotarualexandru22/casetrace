import { describe, expect, it } from "vitest";
import { clampScore, euros, regexLiteral } from "./sql-helpers.js";

describe("regexLiteral", () => {
  it("escapes every regex metacharacter", () => {
    expect(regexLiteral("a.b*c+d?e(f)g[h]i{j}k|l^m$n\\o")).toBe(
      "a\\.b\\*c\\+d\\?e\\(f\\)g\\[h\\]i\\{j\\}k\\|l\\^m\\$n\\\\o",
    );
  });

  it("leaves plain words alone", () => {
    expect(regexLiteral("usdt")).toBe("usdt");
  });
});

describe("euros", () => {
  it.each([
    ["38120.5", "€38,120.50"],
    ["0.07", "€0.07"],
    ["1234567.891", "€1,234,567.89"],
    ["-12", "-€12.00"],
  ])("formats %s as %s", (amount, expected) => {
    expect(euros(amount)).toBe(expected);
  });
});

describe("clampScore", () => {
  it("rounds and keeps scores between 0 and 100", () => {
    expect(clampScore(-5)).toBe(0);
    expect(clampScore(55.6)).toBe(56);
    expect(clampScore(130)).toBe(100);
  });
});
