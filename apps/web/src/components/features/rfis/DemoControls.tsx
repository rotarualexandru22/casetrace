"use client";

import { SIMULATED_REPLIES, type Rfi } from "@casetrace/shared";
import { useState } from "react";
import type { SaveCase } from "@/components/features/cases/use-case-change";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { caseApi } from "@/lib/case-api";

const REPLY_LABELS = {
  complete: "Complete answer",
  partial: "Partial answer",
  evasive: "Evasive answer",
};

// Stand-ins for the customer and for the passing of days, kept apart from the real actions.
export function DemoControls({ caseId, rfi, save }: { caseId: number; rfi: Rfi; save: SaveCase }) {
  const [reply, setReply] = useState<(typeof SIMULATED_REPLIES)[number]>("complete");
  if (rfi.stage === "reply_received") return null;

  return (
    <fieldset className="flex max-w-2xl flex-col gap-2 rounded-md border border-dashed border-ochre/60 bg-ochre-wash/40 p-3">
      <legend className="px-1 text-xs font-semibold">Demo controls</legend>
      <p className="text-xs text-ink-secondary">
        No real customer exists and nobody should wait ten days. Both actions are audited.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <Select
          id={`demo-reply-${rfi.id}`}
          label="Prepared reply"
          fieldClassName="w-44"
          options={SIMULATED_REPLIES.map((value) => ({ value, label: REPLY_LABELS[value] }))}
          value={reply}
          onChange={(event) =>
            setReply(SIMULATED_REPLIES.find((value) => value === event.target.value) ?? "complete")
          }
        />
        <Button
          disabled={save.isPending}
          onClick={() =>
            save.mutate({
              run: () => caseApi.simulateReply(caseId, rfi.id, { reply }),
              message: "Simulated reply received.",
            })
          }
        >
          Simulate customer reply
        </Button>
        <Button
          disabled={save.isPending || rfi.stage !== "waiting"}
          onClick={() =>
            save.mutate({
              run: () => caseApi.fastForward(caseId, rfi.id),
              message: "Moved to the next step.",
            })
          }
        >
          Fast-forward to next step
        </Button>
      </div>
      {rfi.stage !== "waiting" && (
        <p className="text-xs text-ink-secondary">Complete the step that is due to move on.</p>
      )}
    </fieldset>
  );
}
