import type { ActivityEvent } from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import { activityTarget, describeActivity, timeAgo } from "./activity";

const event = (patch: Partial<ActivityEvent>): ActivityEvent => ({
  id: 1,
  at: "2026-12-11T12:00:00.000Z",
  actor: "Ana Analyst",
  action: "sar.taken",
  entityType: "sar",
  entityId: "6",
  caseOriginAlertId: null,
  ...patch,
});

describe("activity feed", () => {
  it("reads an action as a sentence and links the record it touched", () => {
    expect(describeActivity(event({}))).toEqual({
      actor: "Ana Analyst",
      verb: "took",
      station: "sar",
    });
    expect(activityTarget(event({}))).toEqual({ label: "SAR-0006", href: "/sars/6" });
    expect(activityTarget(event({ entityType: "case", entityId: "1" }))).toEqual({
      label: "CS-0001",
      href: "/cases/1",
    });
    expect(activityTarget(event({ entityType: "alert", entityId: "17" }))?.label).toBe("AL-0017");
  });

  it("names the system when no person acted, and links nothing it cannot place", () => {
    expect(describeActivity(event({ actor: null })).actor).toBe("System");
    expect(activityTarget(event({ entityId: null }))).toBeUndefined();
    expect(activityTarget(event({ entityType: "user" }))).toBeUndefined();
  });

  it("places QA verdicts and RFIs at their own stations", () => {
    expect(describeActivity(event({ action: "case.returned" })).station).toBe("qa");
    expect(describeActivity(event({ action: "case.rfi_sent" })).station).toBe("rfi");
  });

  it("says how long ago, in the coarsest unit that fits", () => {
    const now = Date.parse("2026-12-11T12:00:00.000Z");
    const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();
    expect(timeAgo(ago(10), now)).toBe("just now");
    expect(timeAgo(ago(4 * 60), now)).toBe("4 min ago");
    expect(timeAgo(ago(3 * 3600), now)).toBe("3 h ago");
    expect(timeAgo(ago(86400), now)).toBe("1 day ago");
    expect(timeAgo(ago(6 * 86400), now)).toBe("6 days ago");
  });
});
