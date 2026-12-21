import type { ActivityEvent } from "@casetrace/shared";
import { formatDateTime } from "@/lib/format";
import Link from "next/link";
import { activityTarget, describeActivity, timeAgo } from "./activity";

// Each station keeps its own ink on the feed's line, so a glance shows where work is moving.
const STATION_DOT = {
  alert: "border-rule-control",
  sar: "border-blue",
  case: "border-accent",
  rfi: "border-ochre",
  qa: "border-green",
} as const;

// The latest audited workflow actions, newest first, threaded on one vertical line.
export function ActivityFeed({ events, now }: { events: ActivityEvent[]; now: number }) {
  if (events.length === 0) {
    return <p className="text-xs text-ink-secondary">Nothing has happened yet.</p>;
  }
  return (
    <ol aria-label="Recent activity" className="relative flex flex-col gap-3.5">
      <span
        aria-hidden="true"
        className="absolute top-2 bottom-2 left-[0.3125rem] w-px bg-rule-hair"
      />
      {events.map((event) => {
        const { actor, verb, station } = describeActivity(event);
        const target = activityTarget(event);
        return (
          <li key={event.id} className="relative flex gap-3">
            <span
              aria-hidden="true"
              className={`mt-1 size-2.5 shrink-0 rounded-full border-2 bg-paper ${STATION_DOT[station]}`}
            />
            <div className="flex min-w-0 flex-col">
              <p className="min-w-0">
                <span className="font-semibold">{actor}</span> {verb}
                {target && (
                  <>
                    {" "}
                    <Link href={target.href} className="font-mono text-xs font-medium underline">
                      {target.label}
                    </Link>
                  </>
                )}
              </p>
              <time
                dateTime={event.at}
                title={`${formatDateTime(event.at)} UTC`}
                className="text-xs text-ink-secondary"
              >
                {timeAgo(event.at, now)}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
