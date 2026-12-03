"use client";

import type { CaseDetail } from "@casetrace/shared";
import { useState } from "react";
import { CaseSection } from "@/components/features/cases/CaseSection";
import { TextForm } from "@/components/features/cases/TextForm";
import type { SaveCase } from "@/components/features/cases/use-case-change";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { caseApi } from "@/lib/case-api";
import { RfiCard } from "./RfiCard";

// Requests for information on a case, newest first.
export function RfiSection({
  item,
  canWork,
  save,
}: {
  item: CaseDetail;
  canWork: boolean;
  save: SaveCase;
}) {
  const [writing, setWriting] = useState(false);
  const canSend = canWork && item.status === "in_progress";

  return (
    <CaseSection
      title={`Requests for information (${item.rfis.length})`}
      actions={
        canSend &&
        !writing && (
          <Button size="sm" onClick={() => setWriting(true)}>
            New RFI
          </Button>
        )
      }
    >
      {item.rfis.length === 0 && !writing && (
        <p className="text-ink-secondary">
          No RFI sent.
          {canWork && item.status === "open" && " Start the investigation to send one."}
        </p>
      )}
      {canSend && writing && (
        <TextForm
          label="Questions for the customer"
          submitLabel="Send RFI"
          note={
            <Notice>
              Ask about the activity only. Never reveal a suspicion or a possible report to the
              customer: that is tipping off.
            </Notice>
          }
          busy={save.isPending}
          onCancel={() => setWriting(false)}
          onSubmit={(questions) =>
            save.mutate({
              run: () => caseApi.sendRfi(item.id, questions),
              message: "RFI recorded as sent. The case awaits the reply.",
              done: () => setWriting(false),
            })
          }
        />
      )}
      {item.rfis.map((rfi, index) => (
        <RfiCard
          key={rfi.id}
          caseId={item.id}
          rfi={rfi}
          number={item.rfis.length - index}
          canWork={canWork}
          save={save}
        />
      ))}
    </CaseSection>
  );
}
