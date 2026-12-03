"use client";

import {
  CASE_PRIORITIES,
  CASE_TEXT_MAX_LENGTH,
  saveSarRequestSchema,
  submitSarRequestSchema,
  type CasePriority,
  type SarDetail,
  type SarSection,
  type SessionUser,
} from "@casetrace/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { caseReference, PRIORITY_LABELS } from "@/components/features/cases/labels";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/ToastProvider";
import { sarApi } from "@/lib/sar-api";
import { isRequired, SECTION_LABELS, SECTION_ORDER, sarReference } from "./labels";
import type { SaveSar } from "./use-sar-change";

type Destination = "me" | "queue";
type Errors = Partial<Record<SarSection, string>>;

const PRIORITY_OPTIONS = CASE_PRIORITIES.map((value) => ({ value, label: PRIORITY_LABELS[value] }));

// The author's draft: required sections first checked here, then again by the API.
export function SarEditor({
  sar,
  user,
  save,
}: {
  sar: SarDetail;
  user: SessionUser;
  save: SaveSar;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const notify = useToast();
  const form = useRef<HTMLFormElement>(null);
  const [sections, setSections] = useState(sar.sections);
  const [priority, setPriority] = useState<CasePriority>(sar.priority);
  const [errors, setErrors] = useState<Errors>({});
  const [discarding, setDiscarding] = useState(false);
  const joins = sar.customerCase;
  const canTake = user.role === "analyst" && !joins;

  const discard = useMutation({
    mutationFn: () => sarApi.discard(sar.id),
    onSuccess: () => {
      client.removeQueries({ queryKey: ["sar", sar.id] });
      void client.invalidateQueries({ queryKey: ["sars"] });
      notify(`${sarReference(sar.id)} discarded.`);
      router.push("/sars?view=mine");
    },
    onError: (error) => notify(error.message, "error"),
  });

  // Shows each problem under its section and moves to the first.
  function showErrors(issues: { path: PropertyKey[]; message: string }[]) {
    const next: Errors = {};
    for (const issue of issues) {
      const section = SECTION_ORDER.find((value) => value === issue.path[1]);
      if (section) next[section] ??= issue.message;
    }
    setErrors(next);
    const first = SECTION_ORDER.find((section) => next[section]);
    if (first) form.current?.querySelector<HTMLElement>(`#sar-${first}`)?.focus();
  }

  function saveDraft() {
    const parsed = saveSarRequestSchema.safeParse({ sections, priority });
    if (!parsed.success) return showErrors(parsed.error.issues);
    setErrors({});
    save.mutate({ run: () => sarApi.save(sar.id, parsed.data), message: "Draft saved." });
  }

  function file(destination: Destination) {
    const parsed = submitSarRequestSchema.safeParse({ sections, priority, destination });
    if (!parsed.success) return showErrors(parsed.error.issues);
    setErrors({});
    save.mutate({ run: () => sarApi.submit(sar.id, parsed.data), message: "SAR filed." });
  }

  const busy = save.isPending || discard.isPending;

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => event.preventDefault()}
      className="flex max-w-3xl flex-col gap-3"
    >
      {SECTION_ORDER.map((section) => (
        <Textarea
          key={section}
          id={`sar-${section}`}
          label={`${SECTION_LABELS[section]}${isRequired(section) ? " (required)" : ""}`}
          rows={section === "who" || section === "reason" ? 5 : 3}
          maxLength={CASE_TEXT_MAX_LENGTH}
          value={sections[section]}
          onChange={(event) => setSections({ ...sections, [section]: event.target.value })}
          error={errors[section]}
        />
      ))}
      {sar.alerts.length === 0 ? (
        <Select
          id="sar-priority"
          label="Priority"
          fieldClassName="max-w-40"
          options={PRIORITY_OPTIONS}
          value={priority}
          onChange={(e) =>
            setPriority(CASE_PRIORITIES.find((v) => v === e.target.value) ?? "medium")
          }
        />
      ) : (
        <p className="text-ink-secondary">
          {sar.alerts.length} linked alert{sar.alerts.length === 1 ? "" : "s"}; the highest score
          sets the priority.
        </p>
      )}
      <p className="text-ink-secondary">
        {joins
          ? `This customer has an open case, ${caseReference(joins.id)}. The filed SAR goes to its owner.`
          : "A SAR is filed once and cannot be changed afterwards."}
      </p>
      <div className="flex flex-wrap gap-2">
        {canTake && (
          <Button
            variant="primary"
            busy={save.isPending}
            disabled={busy}
            onClick={() => file("me")}
          >
            File and take it
          </Button>
        )}
        <Button
          variant={canTake ? "secondary" : "primary"}
          disabled={busy}
          onClick={() => file("queue")}
        >
          {joins ? "File SAR" : "File to the queue"}
        </Button>
        <Button disabled={busy} onClick={saveDraft}>
          Save draft
        </Button>
        {discarding ? (
          <>
            <Button variant="danger" busy={discard.isPending} onClick={() => discard.mutate()}>
              Confirm discard
            </Button>
            <Button disabled={busy} onClick={() => setDiscarding(false)}>
              Keep draft
            </Button>
          </>
        ) : (
          <Button variant="ghost" disabled={busy} onClick={() => setDiscarding(true)}>
            Discard draft
          </Button>
        )}
      </div>
    </form>
  );
}
