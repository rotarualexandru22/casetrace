import { describe, expect, it } from "vitest";
import { caseReference, slaState } from "./labels";

const now = Date.parse("2026-03-10T12:00:00Z");
const item = (slaDueAt: string, slaBreached = false) => ({
  slaDueAt,
  slaBreached,
  status: "in_progress" as const,
});

describe("SLA wording", () => {
  it("warns within three days and flags a breach", () => {
    expect(slaState(item("2026-03-20T12:00:00Z"), now)).toEqual({
      tone: "neutral",
      text: "Due in 10 days",
    });
    expect(slaState(item("2026-03-11T00:00:00Z"), now)).toEqual({
      tone: "ochre",
      text: "Due in 1 day",
    });
    expect(slaState(item("2026-03-08T12:00:00Z", true), now)).toEqual({
      tone: "red",
      text: "Overdue by 2 days",
    });
  });

  it("stops counting once the case is closed", () => {
    const closed = { ...item("2026-03-01T00:00:00Z"), status: "closed_escalated" as const };
    expect(slaState(closed, now).text).toBe("Closed");
  });
});

describe("case names", () => {
  it("names a case after the alert it was opened from, otherwise by its number", () => {
    expect(caseReference(7, 30)).toBe("AL-0030");
    expect(caseReference(7, null)).toBe("CS-0007");
    expect(caseReference(7)).toBe("CS-0007");
  });
});
