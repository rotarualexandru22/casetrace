import { describe, expect, it } from "vitest";
import { DAY_MS } from "../cases/case-policy.js";
import { fastForwarded, isOverdue, responseDueAt, rfiStage, type RfiDates } from "./rfi-policy.js";

const sentAt = new Date("2026-03-01T09:00:00Z");
const day = (n: number, offsetMs = 0) => new Date(sentAt.getTime() + n * DAY_MS + offsetMs);

const fresh: RfiDates = {
  sentAt,
  dueAt: responseDueAt(sentAt),
  firstReminderAt: null,
  finalReminderAt: null,
  respondedAt: null,
  outcome: null,
};
const reminded = { ...fresh, firstReminderAt: day(5), finalReminderAt: day(8) };

describe("RFI timetable", () => {
  it("waits until each step falls due", () => {
    expect(rfiStage(fresh, day(5, -1))).toBe("waiting");
    expect(rfiStage(fresh, day(5))).toBe("first_reminder_due");
    expect(rfiStage({ ...fresh, firstReminderAt: day(5) }, day(8, -1))).toBe("waiting");
    expect(rfiStage({ ...fresh, firstReminderAt: day(5) }, day(8))).toBe("final_reminder_due");
    expect(rfiStage(reminded, day(10, -1))).toBe("waiting");
    expect(rfiStage(reminded, day(10))).toBe("decision_due");
  });

  it("never skips an unrecorded reminder, however late it is", () => {
    expect(rfiStage(fresh, day(30))).toBe("first_reminder_due");
  });

  it("puts a reply and a decision ahead of the timetable", () => {
    expect(rfiStage({ ...fresh, respondedAt: day(1) }, day(30))).toBe("reply_received");
    expect(rfiStage({ ...reminded, outcome: "no_response" }, day(30))).toBe("closed");
  });

  it("is overdue from the due date only while no reply exists", () => {
    expect(isOverdue(fresh, day(10, -1))).toBe(false);
    expect(isOverdue(fresh, day(10))).toBe(true);
    expect(isOverdue({ ...fresh, respondedAt: day(11) }, day(12))).toBe(false);
  });

  it("fast-forwards exactly to the next step, keeping the intervals", () => {
    const now = day(1);
    const first = { ...fresh, ...fastForwarded(fresh, now) };
    expect(rfiStage(first, now)).toBe("first_reminder_due");
    expect(first.dueAt.getTime() - first.sentAt.getTime()).toBe(10 * DAY_MS);

    const recorded = { ...first, firstReminderAt: now };
    const second = { ...recorded, ...fastForwarded(recorded, now) };
    expect(rfiStage(second, now)).toBe("final_reminder_due");
    expect(second.firstReminderAt?.getTime()).toBe(now.getTime() - 3 * DAY_MS);
  });
});
