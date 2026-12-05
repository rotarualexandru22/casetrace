import type { RedFlagState } from "@casetrace/shared";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { DECISION_LABELS, RED_FLAG_LABELS } from "./labels";

// One red flag with where it came from, what was found and the decision on it.
export function RedFlagRow({ flag, actions }: { flag: RedFlagState; actions?: ReactNode }) {
  // Without actions the row is a record, so an open question is stated.
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 border-b border-rule-hair py-2">
      <div className="min-w-0 flex-1 basis-80">
        <p className="flex flex-wrap items-center gap-1 font-semibold">
          {RED_FLAG_LABELS[flag.code]}
          <Badge>{flag.origin === "suggested" ? "Suggested by a check" : "Added by hand"}</Badge>
          {!flag.decision && !actions && <Badge tone="ochre">Not decided</Badge>}
          {flag.decision && (
            <Badge tone={flag.decision === "confirmed" ? "red" : "neutral"}>
              {DECISION_LABELS[flag.decision]}
            </Badge>
          )}
        </p>
        {flag.evidence && <p className="text-ink-secondary">{flag.evidence}</p>}
      </div>
      {actions}
    </li>
  );
}
