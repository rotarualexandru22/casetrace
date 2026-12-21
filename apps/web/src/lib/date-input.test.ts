import { describe, expect, it } from "vitest";
import {
  addMonths,
  formatDayInput,
  monthGrid,
  monthTitle,
  parseDayInput,
  spokenDay,
} from "./date-input";

describe("typed dates", () => {
  it("shows a stored day as dd/mm/yyyy", () => {
    expect(formatDayInput("2026-12-01")).toBe("01/12/2026");
    expect(formatDayInput("")).toBe("");
  });

  it("reads day first, with any common separator", () => {
    expect(parseDayInput("01/12/2026")).toBe("2026-12-01");
    expect(parseDayInput(" 1.2.2026 ")).toBe("2026-02-01");
    expect(parseDayInput("31-10-2026")).toBe("2026-10-31");
  });

  it("still accepts an ISO day", () => {
    expect(parseDayInput("2025-11-01")).toBe("2025-11-01");
  });

  it("rejects days that do not exist and unfinished input", () => {
    for (const text of ["31/02/2026", "00/05/2026", "12/13/2026", "01/12/26", "01/12", ""]) {
      expect(parseDayInput(text)).toBeUndefined();
    }
  });
});

describe("month view", () => {
  it("starts each week on Monday and covers the whole month", () => {
    const grid = monthGrid("2026-12-11");
    expect(grid).toHaveLength(6);
    // 1 December 2026 is a Tuesday, so the first row starts on Monday 30 November.
    expect(grid[0]?.[0]).toBe("2026-11-30");
    expect(grid[0]?.[1]).toBe("2026-12-01");
    expect(grid.flat()).toContain("2026-12-31");
  });

  it("moves by month without spilling into the next one", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
  });

  it("names days and months in full", () => {
    expect(spokenDay("2026-12-01")).toBe("Tuesday 1 December 2026");
    expect(monthTitle("2026-12-01")).toBe("December 2026");
  });
});
