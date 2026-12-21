import type { AlertDetail, AlertSummary, SessionUser } from "@casetrace/shared";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { EscalateAlert } from "@/components/features/cases/EscalateAlert";
import { caseReference } from "@/components/features/cases/labels";
import { sarReference } from "@/components/features/sars/labels";
import { Button } from "@/components/ui/Button";
import { CloseAlertForm } from "./CloseAlertForm";
import type { Triage } from "./use-triage";

const READ_ONLY_ROLE = {
  qa: "QA reviewers do not triage alerts.",
  admin: "Admins do not triage alerts.",
};

// The actions this role may take on this alert now, or the reason there are none.
export function TriageFooter({
  alert,
  detail,
  user,
  triage,
  closing,
  onClosingChange,
  onClosed,
}: {
  alert: AlertSummary;
  // The full alert once loaded; case links depend on it.
  detail: AlertDetail | undefined;
  user: SessionUser;
  triage: Triage;
  closing: boolean;
  onClosingChange: (closing: boolean) => void;
  onClosed: (id: number) => void;
}) {
  const footer = useRef<HTMLElement>(null);
  const held = useRef(false);
  const pathname = usePathname();
  const pending =
    triage.assign.isPending ||
    triage.openCase.isPending ||
    triage.release.isPending ||
    triage.close.isPending;
  const view = `${alert.status} ${alert.assigneeId} ${closing}`;

  // Actions replace one another; focus that was on a removed button moves to its successor.
  useEffect(() => {
    const element = footer.current;
    if (!element) return;
    const active = document.activeElement;
    if (element.contains(active) && active !== element) held.current = true;
    else if (held.current && !pending && (active === document.body || active === element)) {
      (element.querySelector<HTMLElement>("select, button:not(:disabled)") ?? element).focus();
    }
  }, [view, pending]);

  const explain = (text: string) => <p className="text-ink-secondary">{text}</p>;

  function actions() {
    if (user.role !== "analyst") return explain(READ_ONLY_ROLE[user.role]);
    if (alert.status === "closed_false_positive") return explain("Cleared alerts are read-only.");
    if (alert.status === "escalated") {
      return (
        <p className="text-ink-secondary">
          {detail?.caseId ? "This alert is in a case." : "Escalated alerts are read-only."}{" "}
          {detail?.caseId && pathname !== `/cases/${detail.caseId}` && (
            <Link href={`/cases/${detail.caseId}`} className="font-semibold text-ink underline">
              Open {caseReference(detail.caseId, detail.caseOriginAlertId)}
            </Link>
          )}
          {detail?.sarId && !detail.caseId && (
            <Link href={`/sars/${detail.sarId}`} className="font-semibold text-ink underline">
              Open {sarReference(detail.sarId)}
            </Link>
          )}
        </p>
      );
    }
    // Closing is offered on an unassigned alert too, so obvious noise needs no case.
    const closeForm = (
      <CloseAlertForm
        busy={triage.close.isPending}
        onCancel={() => onClosingChange(false)}
        onSubmit={(request) =>
          triage.close.mutate({ id: alert.id, request }, { onSuccess: () => onClosed(alert.id) })
        }
      />
    );
    if (alert.status === "open") {
      if (closing) return closeForm;
      return (
        <>
          <Button
            variant="primary"
            busy={triage.assign.isPending}
            onClick={() => triage.assign.mutate(alert.id)}
          >
            Assign to me
          </Button>
          <Button onClick={() => onClosingChange(true)}>Close as false positive</Button>
          <p className="w-full text-xs text-ink-secondary">
            Assigning opens a case named after this alert, or adds it to your open case for this
            customer.
          </p>
        </>
      );
    }
    if (alert.assigneeId !== user.id) {
      return explain(
        `Assigned to ${alert.assigneeName ?? "another analyst"}. Only the owner can act on it.`,
      );
    }
    if (closing) return closeForm;
    // An alert taken before Assign opened cases: it can still become a case, or go the older ways.
    return (
      <>
        <Button
          variant="primary"
          busy={triage.openCase.isPending}
          onClick={() => triage.openCase.mutate(alert.id)}
        >
          Open as case
        </Button>
        {detail && <EscalateAlert alert={detail} user={user} />}
        <Button onClick={() => onClosingChange(true)}>Close as false positive</Button>
        <Button busy={triage.release.isPending} onClick={() => triage.release.mutate(alert.id)}>
          Release
        </Button>
      </>
    );
  }

  return (
    <footer
      ref={footer}
      tabIndex={-1}
      onFocus={() => {
        held.current = true;
      }}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (next && !event.currentTarget.contains(next)) held.current = false;
      }}
      className="flex max-h-[70%] shrink-0 flex-wrap gap-2 overflow-auto border-t border-rule-hair bg-band px-5 py-3"
    >
      {actions()}
    </footer>
  );
}
