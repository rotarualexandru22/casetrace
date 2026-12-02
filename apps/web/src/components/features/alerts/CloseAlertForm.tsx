"use client";

import {
  ALERT_CLOSE_REASONS,
  CLOSE_NOTE_MAX_LENGTH,
  CLOSE_NOTE_MIN_LENGTH,
  closeAlertRequestSchema,
  type CloseAlertRequest,
} from "@casetrace/shared";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { CLOSE_REASON_LABELS } from "./labels";

const REASON_OPTIONS = [
  { value: "", label: "Choose a reason" },
  ...ALERT_CLOSE_REASONS.map((value) => ({ value, label: CLOSE_REASON_LABELS[value] })),
];

// The confirming step for clearing an alert; nothing is saved without a reason and a note.
export function CloseAlertForm({
  busy,
  onSubmit,
  onCancel,
}: {
  busy: boolean;
  onSubmit: (request: CloseAlertRequest) => void;
  onCancel: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ reason?: string; note?: string }>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = closeAlertRequestSchema.safeParse({ reason, note });
    if (parsed.success) {
      setErrors({});
      onSubmit(parsed.data);
      return;
    }
    const next: typeof errors = {};
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === "reason") next.reason = "Choose a reason.";
      if (issue.path[0] === "note") next.note ??= issue.message;
    }
    setErrors(next);
    form.current
      ?.querySelector<HTMLElement>(next.reason ? "#close-reason" : "#close-note")
      ?.focus();
  }

  return (
    <form
      ref={form}
      onSubmit={submit}
      noValidate
      aria-label="Close as false positive"
      onKeyDown={(event) => {
        // Escape leaves the form, not the whole drawer.
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }
      }}
      className="flex w-full flex-col gap-2"
    >
      <Select
        id="close-reason"
        label="Reason"
        autoFocus
        options={REASON_OPTIONS}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        error={errors.reason}
      />
      <Textarea
        id="close-note"
        label="Note"
        rows={3}
        maxLength={CLOSE_NOTE_MAX_LENGTH}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        error={errors.note}
        hint={`What you checked and why it is explained. At least ${CLOSE_NOTE_MIN_LENGTH} characters, ${note.length} of ${CLOSE_NOTE_MAX_LENGTH} used.`}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" busy={busy}>
          Clear as false positive
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
      <p className="text-xs text-ink-secondary">
        Clearing is recorded in the audit log and is final.
      </p>
    </form>
  );
}
