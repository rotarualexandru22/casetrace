"use client";

import {
  RED_FLAGS,
  type Investigation,
  type RedFlagCode,
  type RedFlagDecision,
} from "@casetrace/shared";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { investigationApi } from "@/lib/investigation-api";
import { RED_FLAG_LABELS } from "./labels";
import { RedFlagRow } from "./RedFlagRow";
import type { SaveInvestigation } from "./use-investigation";

// Step 2: decide on the suggested red flags and add others from the catalogue.
export function RedFlagStep({
  caseId,
  item,
  save,
}: {
  caseId: number;
  item: Investigation;
  save: SaveInvestigation;
}) {
  const [picked, setPicked] = useState("");
  const listed = new Set(item.redFlags.map((flag) => flag.code));
  const options = RED_FLAGS.filter((flag) => !listed.has(flag.code)).map((flag) => ({
    value: flag.code,
    label: RED_FLAG_LABELS[flag.code],
  }));
  const decide = (code: RedFlagCode, decision: RedFlagDecision | null) =>
    save.mutate({ run: () => investigationApi.decideFlag(caseId, code, decision) });

  return (
    <div className="flex max-w-4xl flex-col gap-3">
      {!item.periodFrom && (
        <p className="text-ink-secondary">Save a review period first to get suggestions.</p>
      )}
      {item.periodFrom && !item.redFlags.length && (
        <p className="text-ink-secondary">The checks suggest nothing for this period.</p>
      )}
      <ul>
        {item.redFlags.map((flag) => (
          <RedFlagRow
            key={flag.code}
            flag={flag}
            actions={
              <div className="flex gap-1" role="group" aria-label={RED_FLAG_LABELS[flag.code]}>
                {(["confirmed", "dismissed"] as const).map((decision) => (
                  <Button
                    key={decision}
                    size="sm"
                    aria-pressed={flag.decision === decision}
                    disabled={save.isPending}
                    variant={flag.decision === decision ? "primary" : "secondary"}
                    onClick={() => decide(flag.code, flag.decision === decision ? null : decision)}
                  >
                    {decision === "confirmed" ? "Confirm" : "Dismiss"}
                  </Button>
                ))}
              </div>
            }
          />
        ))}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <Select
          id="add-flag"
          label="Add a red flag from the catalogue"
          fieldClassName="min-w-0 max-w-xl flex-1"
          options={[{ value: "", label: "Choose" }, ...options]}
          value={picked}
          onChange={(e) => setPicked(e.target.value)}
        />
        <Button
          disabled={!picked || save.isPending}
          onClick={() => {
            const flag = RED_FLAGS.find((candidate) => candidate.code === picked);
            if (!flag) return;
            decide(flag.code, "confirmed");
            setPicked("");
          }}
        >
          Add as confirmed
        </Button>
      </div>
    </div>
  );
}
