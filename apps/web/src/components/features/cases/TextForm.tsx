"use client";

import { CASE_TEXT_MAX_LENGTH, CASE_TEXT_MIN_LENGTH } from "@casetrace/shared";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";

interface Choice {
  label: string;
  options: readonly { value: string; label: string }[];
}

// A required explanation, optionally with one required choice, validated like the API does.
export function TextForm({
  label,
  submitLabel,
  choice,
  note,
  busy,
  onSubmit,
  onCancel,
}: {
  label: string;
  submitLabel: string;
  choice?: Choice;
  note?: ReactNode;
  busy: boolean;
  // `reset` empties the form once the text has been saved.
  onSubmit: (text: string, choice: string, reset: () => void) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState("");
  const [errors, setErrors] = useState<{ text?: string; choice?: string }>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    const next: typeof errors = {};
    if (choice && !picked) next.choice = "Choose one.";
    if (trimmed.length < CASE_TEXT_MIN_LENGTH) {
      next.text = `Write at least ${CASE_TEXT_MIN_LENGTH} characters.`;
    }
    setErrors(next);
    if (next.choice || next.text) {
      form.current?.querySelector<HTMLElement>(next.choice ? "select" : "textarea")?.focus();
      return;
    }
    onSubmit(trimmed, picked, () => {
      setText("");
      setPicked("");
    });
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-2">
      {choice && (
        <Select
          id={`${id}-choice`}
          autoFocus={Boolean(onCancel)}
          label={choice.label}
          fieldClassName="max-w-60"
          options={[{ value: "", label: "Choose" }, ...choice.options]}
          value={picked}
          onChange={(event) => setPicked(event.target.value)}
          error={errors.choice}
        />
      )}
      <Textarea
        id={`${id}-text`}
        // A form opened on demand takes focus; a standing one does not.
        autoFocus={Boolean(onCancel) && !choice}
        label={label}
        rows={3}
        maxLength={CASE_TEXT_MAX_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
        error={errors.text}
        hint={`At least ${CASE_TEXT_MIN_LENGTH} characters.`}
      />
      {note}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" busy={busy}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
