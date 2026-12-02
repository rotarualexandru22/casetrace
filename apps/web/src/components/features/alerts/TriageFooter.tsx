import type { AlertSummary, SessionUser } from "@casetrace/shared";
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
  user,
  triage,
  closing,
  onClosingChange,
  onClosed,
}: {
  alert: AlertSummary;
  user: SessionUser;
  triage: Triage;
  closing: boolean;
  onClosingChange: (closing: boolean) => void;
  onClosed: (id: number) => void;
}) {
  const explain = (text: string) => <p className="text-ink-secondary">{text}</p>;

  function actions() {
    if (user.role !== "analyst") return explain(READ_ONLY_ROLE[user.role]);
    if (alert.status === "closed_false_positive") return explain("Cleared alerts are read-only.");
    if (alert.status === "escalated") return explain("Escalated alerts are read-only.");
    if (alert.status === "open") {
      return (
        <Button
          variant="primary"
          busy={triage.assign.isPending}
          onClick={() => triage.assign.mutate(alert.id)}
        >
          Assign to me
        </Button>
      );
    }
    if (alert.assigneeId !== user.id) {
      return explain(
        `Assigned to ${alert.assigneeName ?? "another analyst"}. Only the owner can act on it.`,
      );
    }
    if (closing) {
      return (
        <CloseAlertForm
          busy={triage.close.isPending}
          onCancel={() => onClosingChange(false)}
          onSubmit={(request) =>
            triage.close.mutate({ id: alert.id, request }, { onSuccess: () => onClosed(alert.id) })
          }
        />
      );
    }
    return (
      <>
        <Button variant="primary" onClick={() => onClosingChange(true)}>
          Close as false positive
        </Button>
        <Button busy={triage.release.isPending} onClick={() => triage.release.mutate(alert.id)}>
          Release
        </Button>
      </>
    );
  }

  return (
    <footer className="flex max-h-[70%] shrink-0 flex-wrap gap-2 overflow-auto border-t-2 border-accent bg-band px-4 py-3">
      {actions()}
    </footer>
  );
}
