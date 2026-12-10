import type { AlertStatus } from "@casetrace/shared";
import type { ReactNode } from "react";
import { STATUS_LABELS } from "./labels";

// Each state has its own station shape, so the marks stay apart without colour.
const MARKS: Record<AlertStatus, { colour: string; shape: ReactNode }> = {
  open: {
    colour: "text-rule-control",
    shape: <circle cx="8" cy="8" r="6.25" />,
  },
  in_review: {
    colour: "text-blue",
    shape: (
      <>
        <path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" fill="currentColor" />
        <circle cx="8" cy="8" r="6.25" />
      </>
    ),
  },
  closed_false_positive: {
    colour: "text-green",
    shape: (
      <>
        <circle cx="8" cy="8" r="6.25" fill="currentColor" />
        <path d="M5 8.2l2 2 4-4.4" className="stroke-paper" strokeWidth="1.75" />
      </>
    ),
  },
  escalated: {
    colour: "text-accent",
    shape: (
      <>
        <circle cx="8" cy="8" r="6.25" fill="currentColor" />
        <path d="M8 11.5V4.8M5.3 7.4L8 4.6l2.7 2.8" className="stroke-paper" strokeWidth="1.75" />
      </>
    ),
  },
};

// The review mark: the stored state of an alert, with its words visible or for screen readers.
export function AlertStatusMark({
  status,
  showLabel = false,
}: {
  status: AlertStatus;
  showLabel?: boolean;
}) {
  const mark = MARKS[status];
  return (
    <span className="inline-flex items-center gap-1.5" title={STATUS_LABELS[status]}>
      <svg
        viewBox="0 0 16 16"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={`shrink-0 ${mark.colour}`}
      >
        {mark.shape}
      </svg>
      <span className={showLabel ? "whitespace-nowrap" : "sr-only"}>{STATUS_LABELS[status]}</span>
    </span>
  );
}
