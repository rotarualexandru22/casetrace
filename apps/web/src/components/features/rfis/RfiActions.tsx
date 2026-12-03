"use client";

import { RFI_OUTCOMES, type Rfi } from "@casetrace/shared";
import { RFI_OUTCOME_LABELS } from "@/components/features/cases/labels";
import { TextForm } from "@/components/features/cases/TextForm";
import type { SaveCase } from "@/components/features/cases/use-case-change";
import { Button } from "@/components/ui/Button";
import { caseApi } from "@/lib/case-api";

// The owner's next real step on an open RFI.
export function RfiActions({ caseId, rfi, save }: { caseId: number; rfi: Rfi; save: SaveCase }) {
  const reminder =
    rfi.stage === "first_reminder_due"
      ? "first"
      : rfi.stage === "final_reminder_due"
        ? "final"
        : undefined;
  // A reply is judged on its quality; silence can only be recorded once the timetable has run out.
  const outcomes = RFI_OUTCOMES.filter((outcome) =>
    rfi.stage === "reply_received" ? outcome !== "no_response" : outcome === "no_response",
  );
  const deciding = rfi.stage === "reply_received" || rfi.stage === "decision_due";

  return (
    <div className="flex flex-col gap-3">
      {reminder && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            busy={save.isPending}
            onClick={() =>
              save.mutate({
                run: () => caseApi.remind(caseId, rfi.id, { reminder }),
                message: "Reminder recorded.",
              })
            }
          >
            Record {reminder} reminder
          </Button>
          <p className="text-ink-secondary">Nothing is emailed; this records that you chased.</p>
        </div>
      )}
      {rfi.stage !== "reply_received" && (
        <details>
          <summary className="cursor-pointer font-semibold">Type in a reply received</summary>
          <div className="pt-2">
            <TextForm
              label="Customer reply"
              submitLabel="Record reply"
              busy={save.isPending}
              onSubmit={(response) =>
                save.mutate({
                  run: () => caseApi.respond(caseId, rfi.id, response),
                  message: "Reply recorded.",
                })
              }
            />
          </div>
        </details>
      )}
      {deciding && (
        <TextForm
          key={rfi.stage}
          label="Assessment"
          submitLabel="Close RFI"
          choice={{
            label: "Outcome",
            options: outcomes.map((value) => ({ value, label: RFI_OUTCOME_LABELS[value] })),
          }}
          busy={save.isPending}
          onSubmit={(comment, picked) => {
            const outcome = outcomes.find((value) => value === picked);
            if (!outcome) return;
            save.mutate({
              run: () => caseApi.decide(caseId, rfi.id, { outcome, comment }),
              message: "RFI closed; the case is back in progress.",
            });
          }}
        />
      )}
    </div>
  );
}
