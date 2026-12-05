"use client";

import {
  CASE_TEXT_MAX_LENGTH,
  saveScopeRequestSchema,
  type Investigation,
} from "@casetrace/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { investigationApi } from "@/lib/investigation-api";
import { fieldErrors } from "./field-errors";
import { ScopeFigures } from "./ScopeFigures";
import { StaleStep } from "./StaleStep";
import type { SaveInvestigation } from "./use-investigation";
import { useStepForm } from "./use-step-form";

// Step 1: what the SAR says, the period under review and the money moved in it.
export function ScopeStep({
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
  const saved = {
    sarSummary: item.sarSummary,
    periodFrom: item.periodFrom ?? "",
    periodTo: item.periodTo ?? "",
  };
  const form = useStepForm(saved, onDirty);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = saveScopeRequestSchema.safeParse({ version: item.version, ...form.values });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    const { sarSummary, periodFrom, periodTo } = parsed.data;
    form.sending({ sarSummary, periodFrom, periodTo });
    save.mutate({
      run: () => investigationApi.saveScope(caseId, parsed.data),
      message: "Scope saved.",
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-2">
        <p className="text-xs text-ink-secondary">
          Changing the period clears decisions on suggested red flags.
        </p>
        {form.stale && <StaleStep onReload={form.reload} onKeep={form.keep} />}
        <Textarea
          id="scope-summary"
          label="The SAR in your own words"
          rows={4}
          maxLength={CASE_TEXT_MAX_LENGTH}
          value={form.values.sarSummary}
          onChange={(e) => form.set({ sarSummary: e.target.value })}
          error={errors.sarSummary}
        />
        <div className="flex flex-wrap gap-2">
          <Input
            id="scope-from"
            type="date"
            label="Review from"
            fieldClassName="max-w-44"
            value={form.values.periodFrom}
            onChange={(e) => form.set({ periodFrom: e.target.value })}
            error={errors.periodFrom}
          />
          <Input
            id="scope-to"
            type="date"
            label="Review to"
            fieldClassName="max-w-44"
            value={form.values.periodTo}
            onChange={(e) => form.set({ periodTo: e.target.value })}
            error={errors.periodTo}
          />
        </div>
        <div>
          <Button type="submit" variant="primary" busy={save.isPending} disabled={form.stale}>
            Save scope
          </Button>
        </div>
      </form>
      {item.scope ? (
        <ScopeFigures figures={item.scope} />
      ) : (
        <p className="text-ink-secondary">
          Save a review period to see money in and out and the largest counterparties.
        </p>
      )}
    </div>
  );
}
