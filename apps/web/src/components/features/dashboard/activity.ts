import type { ActivityEvent } from "@casetrace/shared";
import { alertReference } from "@/lib/format";
import { caseReference } from "@/components/features/cases/labels";
import { sarReference } from "@/components/features/sars/labels";

type Station = "alert" | "sar" | "case" | "rfi" | "qa";

// What each audited action reads as, and the station of the line it happened at.
const ACTIONS: Record<ActivityEvent["action"], { verb: string; station: Station }> = {
  "alert.assigned": { verb: "took", station: "alert" },
  "alert.closed_false_positive": { verb: "cleared", station: "alert" },
  "alert.escalated": { verb: "escalated", station: "alert" },
  "sar.created": { verb: "drafted", station: "sar" },
  "sar.referral_loaded": { verb: "received referral", station: "sar" },
  "sar.submitted": { verb: "filed", station: "sar" },
  "sar.assigned": { verb: "assigned", station: "sar" },
  "sar.taken": { verb: "took", station: "sar" },
  "sar.opened": { verb: "opened a case from", station: "sar" },
  "sar.discarded": { verb: "discarded", station: "sar" },
  "case.created": { verb: "opened", station: "case" },
  "case.started": { verb: "started investigating", station: "case" },
  "case.rfi_sent": { verb: "sent an RFI on", station: "rfi" },
  "case.rfi_closed": { verb: "closed the RFI on", station: "rfi" },
  "case.submitted_to_qa": { verb: "sent to QA", station: "qa" },
  "case.approved": { verb: "approved", station: "qa" },
  "case.returned": { verb: "returned", station: "qa" },
};

// The record an event touched, with its reference and its page.
export function activityTarget(event: ActivityEvent): { label: string; href: string } | undefined {
  const id = Number(event.entityId);
  if (!event.entityId || !Number.isInteger(id)) return undefined;
  if (event.entityType === "alert")
    return { label: alertReference(id), href: `/alerts?status=all&alert=${id}` };
  if (event.entityType === "sar") return { label: sarReference(id), href: `/sars/${id}` };
  if (event.entityType === "case")
    return { label: caseReference(id, event.caseOriginAlertId), href: `/cases/${id}` };
  return undefined;
}

// "Ana Analyst took SAR-0006"; events without a person are the system's own.
export function describeActivity(event: ActivityEvent): {
  actor: string;
  verb: string;
  station: Station;
} {
  const action = ACTIONS[event.action];
  return { actor: event.actor ?? "System", verb: action.verb, station: action.station };
}

// "just now", "4 min ago", "3 h ago", "2 days ago", measured from `now`.
export function timeAgo(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
