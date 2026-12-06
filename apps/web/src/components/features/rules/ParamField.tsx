"use client";

import type { RuleParamField } from "@casetrace/shared";
import { capitalize } from "@/components/features/alerts/labels";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { describeRange, formatParam, splitList, unitLabel, type FormValue } from "@/lib/rule-form";

const OPTION_LABELS: Record<string, string> = { p2p: "P2P" };

// One parameter: its control, what it means, its allowed range and the value in use if changed.
export function ParamField({
  field,
  value,
  inUse,
  error,
  disabled,
  onChange,
}: {
  field: RuleParamField;
  value: FormValue;
  inUse: unknown;
  error: string | undefined;
  disabled: boolean;
  onChange: (value: FormValue) => void;
}) {
  const id = `param-${field.key}`;
  const unit = unitLabel(field);
  const label = unit ? `${field.title} (${unit.replace(/[()]/g, "")})` : field.title;
  const changed = formatParam(inUse) !== formatParam(valueAsParam(field, value));
  const hint = [
    field.description,
    describeRange(field),
    changed ? `In use: ${formatParam(inUse)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (field.kind === "choices") {
    const picked = Array.isArray(value) ? value : [];
    return (
      <fieldset
        className="flex min-w-0 flex-col gap-1"
        aria-describedby={`${id}-note`}
        aria-invalid={error ? true : undefined}
      >
        <legend className="text-xs font-semibold text-ink-secondary">{field.title}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {field.options.map((option) => (
            <label key={option} className="flex h-8 items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={picked.includes(option)}
                disabled={disabled}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...picked, option]
                      : picked.filter((item) => item !== option),
                  )
                }
              />
              {OPTION_LABELS[option] ?? capitalize(option)}
            </label>
          ))}
        </div>
        <p id={`${id}-note`} className={`text-xs ${error ? "text-red" : "text-ink-secondary"}`}>
          {error ?? hint}
        </p>
      </fieldset>
    );
  }

  if (field.kind === "list") {
    return (
      <Textarea
        id={id}
        label={`${field.title}, separated by commas`}
        rows={2}
        value={String(value)}
        error={error}
        hint={hint}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }

  return (
    <Input
      id={id}
      label={label}
      type={field.kind === "date" ? "date" : "text"}
      inputMode={field.kind === "number" ? "decimal" : undefined}
      value={String(value)}
      error={error}
      hint={hint}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

// The form value as it would be sent, so "3" and 3 compare equal with the value in use.
function valueAsParam(field: RuleParamField, value: FormValue): unknown {
  if (field.kind === "number") return Number(value);
  if (field.kind === "list") return splitList(String(value));
  return value;
}
