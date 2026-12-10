import { describe, expect, it } from "vitest";
import { alertsHref, barPercent, caseStatusHref, pastDueHref } from "./labels";

describe("barPercent", () => {
  it("scales to the largest value and draws nothing for zero", () => {
    expect(barPercent(5, 20)).toBe(25);
    expect(barPercent(20, 20)).toBe(100);
    expect(barPercent(0, 20)).toBe(0);
    expect(barPercent(0, 0)).toBe(0);
  });
});

describe("dashboard links", () => {
  it("opens the alert queue on one rule and status", () => {
    expect(alertsHref("STRUCTURING", "escalated")).toBe(
      "/alerts?status=escalated&rule=STRUCTURING",
    );
    expect(alertsHref("FUNNEL", "all")).toBe("/alerts?status=all&rule=FUNNEL");
    // Unreviewed is the queue's default status, so the address leaves it out.
    expect(alertsHref("FUNNEL", "open")).toBe("/alerts?rule=FUNNEL");
  });

  it("opens the case list by status, or past due by priority", () => {
    expect(caseStatusHref("closed_escalated")).toBe("/cases?status=closed_escalated");
    expect(pastDueHref("high")).toBe("/cases?priority=high&breached=true");
  });
});
