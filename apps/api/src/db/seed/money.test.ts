import { describe, expect, it } from "vitest";
import { centsToDecimal, eurosToCents, shareOfCents } from "./money.js";

describe("centsToDecimal", () => {
  it.each([
    [0, "0.00"],
    [5, "0.05"],
    [100, "1.00"],
    [123456, "1234.56"],
    [999_999_999_999, "9999999999.99"],
  ])("formats %i cents as %s", (cents, expected) => {
    expect(centsToDecimal(cents)).toBe(expected);
  });

  it("rejects negative and fractional cents", () => {
    expect(() => centsToDecimal(-1)).toThrow(RangeError);
    expect(() => centsToDecimal(10.5)).toThrow(RangeError);
  });
});

describe("eurosToCents", () => {
  it("converts whole euros", () => {
    expect(eurosToCents(9950)).toBe(995_000);
  });

  it("rejects fractional euros", () => {
    expect(() => eurosToCents(0.1)).toThrow(RangeError);
  });
});

describe("shareOfCents", () => {
  it("rounds to the nearest cent", () => {
    expect(shareOfCents(1001, 0.5)).toBe(501);
    expect(shareOfCents(10_000, 0.95)).toBe(9500);
  });
});
