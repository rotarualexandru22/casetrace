import { describe, expect, it } from "vitest";
import { slaState } from "./labels";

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
