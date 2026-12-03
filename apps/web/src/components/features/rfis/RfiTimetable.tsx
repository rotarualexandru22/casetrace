import type { Rfi } from "@casetrace/shared";
import { Table, Td, Th } from "@/components/ui/Table";
import { formatDateTime } from "@/lib/format";

// The four dated steps of an RFI and what has happened at each.
export function RfiTimetable({ rfi }: { rfi: Rfi }) {
  const reminder = (stage: Rfi["stage"], doneAt: string | null) => {
    if (doneAt) return `Recorded ${formatDateTime(doneAt)}`;
    if (rfi.stage === stage) return "Due now";
    return rfi.stage === "closed" || rfi.stage === "reply_received" ? "Not needed" : "Upcoming";
  };
  const decision = () => {
    if (rfi.decidedAt) return `Decided ${formatDateTime(rfi.decidedAt)}`;
    if (rfi.stage === "reply_received") return "Reply received: assess it now";
    return rfi.overdue ? "Overdue" : "Upcoming";
  };
  const steps = [
    ["RFI sent", rfi.sentAt, `Sent by ${rfi.sentByName}`],
    ["First reminder", rfi.firstReminderDueAt, reminder("first_reminder_due", rfi.firstReminderAt)],
    ["Final reminder", rfi.finalReminderDueAt, reminder("final_reminder_due", rfi.finalReminderAt)],
    ["Reply due and decision", rfi.dueAt, decision()],
  ] as const;

  return (
    <div className="max-w-2xl overflow-x-auto">
      <Table>
        <thead>
          <tr>
            <Th>Step and date (UTC)</Th>
            <Th>State</Th>
          </tr>
        </thead>
        <tbody>
          {steps.map(([step, date, state]) => (
            <tr key={step}>
              <Td>
                <div className="font-semibold">{step}</div>
                <div className="text-xs text-ink-secondary">{formatDateTime(date)}</div>
              </Td>
              <Td>{state}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
