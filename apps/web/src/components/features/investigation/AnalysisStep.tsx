"use client";

import {
  CASE_TEXT_MAX_LENGTH,
  saveAnalysisRequestSchema,
  type Investigation,
} from "@casetrace/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { investigationApi } from "@/lib/investigation-api";
import { StaleStep } from "./StaleStep";
import type { SaveInvestigation } from "./use-investigation";
import { useStepForm } from "./use-step-form";

// Step 3: the analyst's account of what is happening.
export function AnalysisStep({
  caseId,
  item,
  save,
  onDirty,
}: {
  caseId: number;
  item: Investigation;
  save: SaveInvestigation;
  onDirty: (dirty: boolean) => void;
}) {
  const form = useStepForm({ analysis: item.analysis }, onDirty);
  const [error, setError] = useState<string>();

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = saveAnalysisRequestSchema.safeParse({ version: item.version, ...form.values });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    form.sending({ analysis: parsed.data.analysis });
    save.mutate({
      run: () => investigationApi.saveAnalysis(caseId, parsed.data),
      message: "Analysis saved.",
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-2">
      {form.stale && <StaleStep onReload={form.reload} onKeep={form.keep} />}
      <Textarea
        id="analysis-text"
        label="What is happening on the account"
        rows={10}
        maxLength={CASE_TEXT_MAX_LENGTH}
        value={form.values.analysis}
        onChange={(e) => form.set({ analysis: e.target.value })}
        error={error}
      />
      <div>
        <Button type="submit" variant="primary" busy={save.isPending} disabled={form.stale}>
          Save analysis
        </Button>
      </div>
    </form>
  );
}
