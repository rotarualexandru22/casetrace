"use client";

import {
  CASE_TEXT_MAX_LENGTH,
  INVESTIGATION_OUTCOMES,
  saveDecisionRequestSchema,
  type Investigation,
} from "@casetrace/shared";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { SaveCase } from "@/components/features/cases/use-case-change";
import { sarReference } from "@/components/features/sars/labels";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { caseApi } from "@/lib/case-api";
import { investigationApi } from "@/lib/investigation-api";
import { fieldErrors } from "./field-errors";
import { OUTCOME_HINTS, OUTCOME_LABELS } from "./labels";
import { StaleStep } from "./StaleStep";
import type { SaveInvestigation } from "./use-investigation";
import { useStepForm } from "./use-step-form";

const OUTCOME_OPTIONS = [
  { value: "", label: "Choose" },
  ...INVESTIGATION_OUTCOMES.map((value) => ({ value, label: OUTCOME_LABELS[value] })),
];

// Step 4: the proposed outcome, why, and the submission to QA.
export function DecisionStep({
  caseId,
  item,
  save,
  saveCase,
  unsaved,
  onDirty,
}: {
  caseId: number;
  item: Investigation;
  save: SaveInvestigation;
  saveCase: SaveCase;
  // Another step holds text that has not been saved.
  unsaved: boolean;
  onDirty: (dirty: boolean) => void;
}) {
  const saved = { outcome: item.outcome ?? "", rationale: item.rationale };
  const form = useStepForm<{ outcome: string; rationale: string }>(saved, onDirty);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const outcome = INVESTIGATION_OUTCOMES.find((value) => value === form.values.outcome);
  const unsavedText = unsaved || form.dirty;
  const blockers = [...item.missing, ...(unsavedText ? ["Save the text you changed."] : [])];

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = saveDecisionRequestSchema.safeParse({ version: item.version, ...form.values });
    if (!parsed.success) {
      const found = fieldErrors(parsed.error.issues);
      return setErrors({ ...found, outcome: found.outcome && "Choose an outcome." });
    }
    setErrors({});
    form.sending({ outcome: parsed.data.outcome, rationale: parsed.data.rationale });
    save.mutate({
      run: () => investigationApi.saveDecision(caseId, parsed.data),
      message: "Decision saved.",
    });
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <form onSubmit={submit} noValidate className="flex flex-col gap-2">
        {form.stale && <StaleStep onReload={form.reload} onKeep={form.keep} />}
        <Select
          id="decision-outcome"
          label="Outcome"
          fieldClassName="max-w-60"
          options={OUTCOME_OPTIONS}
          value={form.values.outcome}
          onChange={(e) => form.set({ outcome: e.target.value })}
          error={errors.outcome}
        />
        {outcome && <p className="text-xs text-ink-secondary">{OUTCOME_HINTS[outcome]}</p>}
        <Textarea
          id="decision-rationale"
          label="Why this outcome"
          rows={5}
          maxLength={CASE_TEXT_MAX_LENGTH}
          value={form.values.rationale}
          onChange={(e) => form.set({ rationale: e.target.value })}
          error={errors.rationale}
        />
        <div>
          <Button type="submit" busy={save.isPending} disabled={form.stale}>
            Save decision
          </Button>
        </div>
      </form>
      {blockers.length > 0 && (
        <Notice>
          <p className="font-semibold">Before sending to QA</p>
          <ul className="list-disc pl-5">
            {blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
          {item.waitingSarIds.length > 0 && (
            <p className="flex flex-wrap gap-x-2">
              <span>Waiting:</span>
              {item.waitingSarIds.map((id) =>
                // Following a link would discard unsaved text, so it appears once all is saved.
                unsavedText ? (
                  <span key={id}>{sarReference(id)}</span>
                ) : (
                  <Link key={id} href={`/sars/${id}`} className="underline">
                    Open {sarReference(id)}
                  </Link>
                ),
              )}
            </p>
          )}
        </Notice>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          busy={saveCase.isPending}
          disabled={blockers.length > 0 || save.isPending}
          onClick={() => {
            const { version } = item;
            if (!version) return;
            saveCase.mutate({
              run: () => caseApi.submit(caseId, version),
              message: "Case submitted to QA.",
              // This section is about to close; focus moves to the case bar.
              done: () => document.getElementById("case-actions")?.focus(),
            });
          }}
        >
          Send to QA
        </Button>
        <p className="text-xs text-ink-secondary">
          The case becomes read-only while QA reviews it.
        </p>
      </div>
    </div>
  );
}
