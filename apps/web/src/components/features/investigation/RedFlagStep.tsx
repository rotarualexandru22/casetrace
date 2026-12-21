"use client";

import {
  RED_FLAGS,
  type Investigation,
  type RedFlagCode,
  type RedFlagState,
} from "@casetrace/shared";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TrashIcon } from "@/components/ui/icons";
import { Select } from "@/components/ui/Select";
import { investigationApi } from "@/lib/investigation-api";
import { RED_FLAG_LABELS } from "./labels";
import { RedFlagRow } from "./RedFlagRow";
import type { SaveInvestigation } from "./use-investigation";

// The red flags the analyst keeps: suggestions count until removed, catalogue picks join at the
// top, and the trash icon takes one off (a suggestion is kept on record as dismissed).
export function RedFlagStep({
  caseId,
  item,
  save,
}: {
  caseId: number;
  item: Investigation;
  save: SaveInvestigation;
}) {
  // Flags picked here, newest first, so a new pick shows at the top of the list.
  const [added, setAdded] = useState<RedFlagCode[]>([]);
  const kept = item.redFlags.filter((flag) => flag.decision !== "dismissed");
  const rank = (flag: RedFlagState) => {
    const at = added.indexOf(flag.code);
    if (at >= 0) return at;
    return flag.origin === "manual" ? added.length : added.length + 1;
  };
  const listed = [...kept].sort((a, b) => rank(a) - rank(b));
  const shown = new Set(kept.map((flag) => flag.code));
  const options = RED_FLAGS.filter((flag) => !shown.has(flag.code)).map((flag) => ({
    value: flag.code,
    label: RED_FLAG_LABELS[flag.code],
  }));

  function add(code: RedFlagCode) {
    if (save.isPending) return;
    setAdded((current) => [code, ...current.filter((value) => value !== code)]);
    save.mutate({ run: () => investigationApi.decideFlag(caseId, code, "confirmed") });
  }

  // A hand-picked flag is deleted; a suggested one is recorded as dismissed.
  function remove(flag: RedFlagState) {
    if (save.isPending) return;
    const decision = flag.origin === "manual" ? null : "dismissed";
    save.mutate({ run: () => investigationApi.decideFlag(caseId, flag.code, decision) });
    setAdded((current) => current.filter((value) => value !== flag.code));
    document.getElementById("add-flag")?.focus();
  }

  return (
    <div className="flex max-w-4xl flex-col gap-3">
      {!item.periodFrom && (
        <p className="text-ink-secondary">Save a review period first to get suggestions.</p>
      )}
      <Select
        id="add-flag"
        label="Add a red flag from the catalogue"
        fieldClassName="max-w-xl"
        options={[{ value: "", label: "Choose a red flag to add" }, ...options]}
        value=""
        onChange={(e) => {
          const flag = RED_FLAGS.find((candidate) => candidate.code === e.target.value);
          if (flag) add(flag.code);
        }}
      />
      {listed.length === 0 ? (
        <p className="text-ink-secondary">
          {item.periodFrom
            ? "No red flags yet. The checks suggest nothing for this period; add any you see."
            : "No red flags yet."}
        </p>
      ) : (
        <ul aria-label="Red flags" className="border-t border-rule-hair">
          {listed.map((flag) => (
            <RedFlagRow
              key={flag.code}
              flag={flag}
              actions={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-disabled={save.isPending || undefined}
                  aria-label={`Remove ${RED_FLAG_LABELS[flag.code]}`}
                  title="Remove"
                  onClick={() => remove(flag)}
                  className="shrink-0 text-red hover:bg-red-wash"
                >
                  <TrashIcon />
                </Button>
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
}
