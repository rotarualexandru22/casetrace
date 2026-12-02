import type { AlertDetail } from "@casetrace/shared";
import { Notice } from "@/components/ui/Notice";
import { DrawerSection, Facts } from "./DrawerSection";
import { buildEvidence } from "./evidence";
import { TestKey } from "./TestKey";
import { TransactionSchedule } from "./TransactionSchedule";

// Sections 2 and 3: the rule's tests against the stored thresholds, and the supporting entries.
export function EvidenceSections({ alert }: { alert: AlertDetail }) {
  const evidence = buildEvidence(alert);

  return (
    <>
      <DrawerSection number={2} title="Tests applied">
        {evidence.recognised ? (
          <ul className="flex flex-col">
            {evidence.tests.map((test) => (
              <li key={test.key} className="flex gap-2 border-b border-rule-hair py-1.5">
                <span className="pt-0.5">
                  <TestKey letter={test.key} />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{test.label}</p>
                  <p>
                    <span className="text-ink-secondary">Observed </span>
                    {test.observed}
                  </p>
                  <p>
                    <span className="text-ink-secondary">Required </span>
                    {test.required}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <Notice>
              This rule has no detailed layout. The stored figures are shown as recorded.
            </Notice>
            <Facts items={evidence.rawMetrics ?? []} />
          </>
        )}
        <p className="text-xs text-ink-secondary">
          Thresholds are those stored with the alert when it fired.
        </p>
      </DrawerSection>

      <DrawerSection number={3} title="Supporting transactions">
        {evidence.caveat && <Notice>{evidence.caveat}</Notice>}
        {alert.transactions.length === 0 && <p>No transactions are attached to this alert.</p>}
        {evidence.schedules
          .filter((schedule) => schedule.rows.length > 0)
          .map((schedule) => (
            <TransactionSchedule key={`${alert.id}-${schedule.id}`} schedule={schedule} />
          ))}
        {evidence.note && (
          <p className="max-w-[70ch] text-xs text-ink-secondary">{evidence.note}</p>
        )}
      </DrawerSection>
    </>
  );
}
