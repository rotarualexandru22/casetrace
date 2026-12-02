import { describe, expect, it } from "vitest";
import {
  alertReference,
  formatDateTime,
  formatMoney,
  formatPeriod,
  percentOf,
  sumAmounts,
} from "./format";

describe("money", () => {
  it("formats decimal strings without losing precision", () => {
    expect(formatMoney("38120.5")).toBe("€38,120.50");
    expect(formatMoney("-0.05")).toBe("-€0.05");
    expect(formatMoney("9007199254740993.07")).toBe("€9,007,199,254,740,993.07");
    expect(formatMoney("12.00", "USD")).toBe("USD 12.00");
  });

  it("adds amounts exactly", () => {
    expect(sumAmounts(["0.10", "0.20"])).toBe("0.30");
    expect(sumAmounts([])).toBe("0.00");
  });

  it("never rounds a share up to the threshold", () => {
    expect(percentOf("9999.99", "10000.00")).toBe("99.9%");
    expect(percentOf("1.00", "0.00")).toBe("n/a");
  });
});

describe("dates and references", () => {
  it("formats in UTC whatever the machine's time zone", () => {
    expect(formatDateTime("2026-09-30T23:30:00-02:00")).toBe("01 Oct 2026, 01:30");
  });

  it("collapses a single-day period", () => {
    expect(formatPeriod("2026-09-01T01:00:00Z", "2026-09-01T22:00:00Z")).toBe("01 Sep 2026");
  });

  it("pads alert references", () => {
    expect(alertReference(42)).toBe("AL-0042");
    expect(alertReference(12345)).toBe("AL-12345");
  });
});
