import type { RfiOutcome, RfiStage } from "@casetrace/shared";
import { DAY_MS } from "../cases/case-policy.js";

// Demo timetable in days after sending.
export const RFI_SCHEDULE = { firstReminderDay: 5, finalReminderDay: 8, dueDay: 10 } as const;

export interface RfiDates {
  sentAt: Date;
  dueAt: Date;
  firstReminderAt: Date | null;
  finalReminderAt: Date | null;
  respondedAt: Date | null;
  outcome: RfiOutcome | null;
}

const daysAfter = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

export const firstReminderDueAt = (sentAt: Date) =>
  daysAfter(sentAt, RFI_SCHEDULE.firstReminderDay);
export const finalReminderDueAt = (sentAt: Date) =>
  daysAfter(sentAt, RFI_SCHEDULE.finalReminderDay);
export const responseDueAt = (sentAt: Date) => daysAfter(sentAt, RFI_SCHEDULE.dueDay);

// The next dated step while a reply is awaited; reminders are taken strictly in order.
function nextStep(rfi: RfiDates): { stage: RfiStage; at: Date } {
  if (!rfi.firstReminderAt) {
    return { stage: "first_reminder_due", at: firstReminderDueAt(rfi.sentAt) };
  }
  if (!rfi.finalReminderAt) {
    return { stage: "final_reminder_due", at: finalReminderDueAt(rfi.sentAt) };
  }
  return { stage: "decision_due", at: rfi.dueAt };
}

// Derives where an RFI stands at a given moment, so no scheduler has to update it.
export function rfiStage(rfi: RfiDates, now: Date): RfiStage {
  if (rfi.outcome) return "closed";
  if (rfi.respondedAt) return "reply_received";
  const step = nextStep(rfi);
  return now >= step.at ? step.stage : "waiting";
}

export function isOverdue(rfi: RfiDates, now: Date): boolean {
  return !rfi.outcome && !rfi.respondedAt && now >= rfi.dueAt;
}

// Demo only: moves every recorded date back so that the next step falls due right now.
export function fastForwarded(rfi: RfiDates, now: Date) {
  const delta = nextStep(rfi).at.getTime() - now.getTime();
  const shift = (date: Date) => new Date(date.getTime() - delta);
  return {
    sentAt: shift(rfi.sentAt),
    dueAt: shift(rfi.dueAt),
    firstReminderAt: rfi.firstReminderAt && shift(rfi.firstReminderAt),
    finalReminderAt: rfi.finalReminderAt && shift(rfi.finalReminderAt),
  };
}
