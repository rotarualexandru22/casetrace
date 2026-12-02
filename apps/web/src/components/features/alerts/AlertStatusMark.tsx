import type { AlertStatus } from "@casetrace/shared";
import type { ReactNode } from "react";
import { STATUS_LABELS } from "./labels";

// Each state has its own shape, so the marks stay apart without colour.
const MARKS: Record<AlertStatus, { colour: string; shape: ReactNode }> = {
  open: {
    colour: "text-rule-control",
    shape: <rect x="1.5" y="1.5" width="13" height="13" />,
  },
  in_review: {
    colour: "text-blue",
    shape: (
      <>
        <path d="M1.5 14.5L14.5 1.5v13z" fill="currentColor" />
        <rect x="1.5" y="1.5" width="13" height="13" />
      </>
    ),
  },
  closed_false_positive: {
    colour: "text-accent",
    shape: (
      <>
        <rect x="1.5" y="1.5" width="13" height="13" />
        <path d="M4 7l3 3 5-6M3 12.5h10" />
      </>
    ),
  },
  escalated: {
    colour: "text-red",
    shape: (
      <>
        <rect x="1.5" y="1.5" width="13" height="13" fill="currentColor" />
        <path d="M8 12V4.5M4.8 7.5L8 4.2l3.2 3.3" className="stroke-paper" />
      </>
    ),
  },
};

// The review tick mark: the stored state of an alert, with its words visible or for screen readers.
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
        aria-hidden="true"
        className={`shrink-0 ${mark.colour}`}
      >
        {mark.shape}
      </svg>
      <span className={showLabel ? "whitespace-nowrap" : "sr-only"}>{STATUS_LABELS[status]}</span>
    </span>
  );
}
