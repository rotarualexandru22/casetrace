import type { AlertSummary, SarDetail } from "@casetrace/shared";
import { Button } from "@/components/ui/Button";
import { alertReference } from "@/lib/format";

// Why an alert can no longer be filed with this draft, or null while the author still holds it.
function blocker(alert: AlertSummary, userId: number): string | null {
  if (alert.status === "closed_false_positive") return "closed as a false positive";
  if (alert.status === "escalated") return "already escalated";
  if (alert.assigneeId !== userId) return "no longer assigned to you";
  return null;
}

// The alerts a draft will escalate, each removable; the highest score sets the priority.
export function DraftAlerts({
  sar,
  userId,
  busy,
  onRemove,
}: {
  sar: SarDetail;
  userId: number;
  busy: boolean;
  onRemove: (alertId: number) => void;
}) {
  if (!sar.alerts.length) return null;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-xs font-semibold text-ink-secondary">
        Linked alerts; the highest score sets the priority
      </legend>
      <ul>
        {sar.alerts.map((alert) => {
          const problem = blocker(alert, userId);
          return (
            <li
              key={alert.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-rule-hair py-1"
            >
              <span>
                <span className="font-mono text-xs font-medium">{alertReference(alert.id)}</span>{" "}
                {alert.rule.name} · score {alert.score}
                {problem && (
                  <span className="text-red"> · Cannot be filed: {problem}. Remove it.</span>
                )}
              </span>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => onRemove(alert.id)}
                aria-label={`Remove ${alertReference(alert.id)} from this draft`}
              >
                Remove
              </Button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
