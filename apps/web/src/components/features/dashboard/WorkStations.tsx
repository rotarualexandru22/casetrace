import type { WorkStations as Counts } from "@casetrace/shared";
import Link from "next/link";
import { OPTIONAL_STATIONS } from "@/components/features/workflow/stations";
import { caseStatusHref } from "./labels";

interface Stop {
  name: string;
  count: number;
  noun: string;
  note: string;
  href: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// The five stations with what waits at each, read left to right like the record's own line.
function stops(c: Counts): Stop[] {
  return [
    {
      name: "Alert",
      count: c.alertsUnreviewed + c.alertsInReview,
      noun: "alerts awaiting a decision",
      note: `${c.alertsUnreviewed} unreviewed · ${c.alertsInReview} in review`,
      href: "/alerts",
    },
    {
      name: "SAR",
      count: c.sarsQueued + c.sarsAssigned,
      noun: "SARs waiting to become cases",
      note: `${c.sarsQueued} queued · ${c.sarsAssigned} assigned`,
      href: "/sars",
    },
    {
      name: "Case",
      count: c.casesInvestigating,
      noun: "cases under investigation",
      note: c.casesOverdue > 0 ? `${c.casesOverdue} past due` : "None past due",
      href: "/cases",
    },
    {
      name: "RFI",
      count: c.casesAwaitingRfi,
      noun: "cases waiting on a reply",
      note: "Awaiting the customer",
      href: caseStatusHref("pending_rfi"),
    },
    {
      name: "QA review",
      count: c.casesAwaitingQa,
      noun: "cases waiting for QA",
      note: `${plural(c.casesClosed, "case")} closed so far`,
      href: caseStatusHref("pending_qa"),
    },
  ];
}

// Where the work stands: the workflow line drawn once for the whole book, with the count at each station.
export function WorkStations({ counts }: { counts: Counts }) {
  const list = stops(counts);
  return (
    <ol
      aria-label="Where the work stands"
      className="relative grid grid-cols-2 gap-y-6 sm:grid-cols-5"
    >
      {/* The line runs through every station dot; it is drawn once behind the columns. */}
      <span
        aria-hidden="true"
        className="absolute top-[0.6875rem] right-[10%] left-[10%] hidden h-1.5 rounded-full bg-accent/25 sm:block"
      />
      {list.map((stop) => {
        const busy = stop.count > 0;
        return (
          <li
            key={stop.name}
            className="relative flex flex-col items-center gap-2 px-2 text-center"
          >
            <span
              aria-hidden="true"
              className={`relative z-10 size-6 rounded-full border-4 bg-paper transition-colors duration-200 ${
                busy ? "border-accent ring-[6px] ring-accent/15" : "border-rule-control"
              }`}
            />
            <span className="text-xs font-bold tracking-[0.06em] text-ink-secondary uppercase">
              {stop.name}
            </span>
            <span className="-mt-1.5 min-h-[0.9rem] text-label text-ink-secondary">
              {OPTIONAL_STATIONS.has(stop.name) ? "(optional)" : ""}
            </span>
            <Link
              href={stop.href}
              className="rounded-sm text-[2rem] leading-none font-extrabold tracking-[-0.02em] [font-variant-numeric:lining-nums] hover:text-accent"
            >
              {stop.count}
              <span className="sr-only"> {stop.noun}</span>
            </Link>
            <span className="text-xs text-ink-secondary">{stop.note}</span>
          </li>
        );
      })}
    </ol>
  );
}
