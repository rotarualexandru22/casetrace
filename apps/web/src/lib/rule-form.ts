import type { RuleParamField } from "@casetrace/shared";

// What the form holds for each parameter: text for numbers, dates and lists, picks for choices.
export type FormValue = string | string[];
export type FormValues = Record<string, FormValue>;

const UNIT_LABELS: Record<NonNullable<RuleParamField["unit"]>, string> = {
  EUR: "EUR",
  days: "days",
  hours: "hours",
  count: "",
  share: "(0 to 1)",
  times: "times",
};

export function unitLabel(field: RuleParamField): string {
  return field.unit ? UNIT_LABELS[field.unit] : "";
}

// Comma- or line-separated text as a list of trimmed, non-empty items.
export function splitList(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

// A plain decimal such as "10,000" or "0.9"; hex, exponents and other text are refused.
export function parseDecimal(text: string): number | null {
  const plain = text.trim().replace(/[,\s]/g, "");
  return /^-?\d+(\.\d+)?$/.test(plain) ? Number(plain) : null;
}

// Stored params as form values; lists are edited as comma-separated text.
export function toFormValues(
  fields: RuleParamField[],
  params: Record<string, unknown>,
): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    const value = params[field.key];
    if (field.kind === "choices") {
      values[field.key] = Array.isArray(value) ? value.map(String) : [];
    } else if (field.kind === "list") {
      values[field.key] = Array.isArray(value) ? value.map(String).join(", ") : "";
    } else {
      values[field.key] = value === undefined || value === null ? "" : String(value);
    }
  }
  return values;
}

// Form values as params for the API. Text that is not a number is reported here; every other
// rule (ranges, list contents) is checked by the API against the rule's own schema.
export function toParams(
  fields: RuleParamField[],
  values: FormValues,
): { params: Record<string, unknown>; errors: Record<string, string> } {
  const params: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const value = values[field.key];
    if (field.kind === "choices") {
      params[field.key] = Array.isArray(value) ? value : [];
    } else if (field.kind === "list") {
      params[field.key] = String(value ?? "")
        .split(/[,\n]/)
        .map((item) => item.trim())
        .filter(Boolean);
    } else if (field.kind === "number") {
      const number = parseDecimal(String(value ?? ""));
      if (number === null) errors[field.key] = "Enter a number, such as 9500 or 0.9.";
      else params[field.key] = number;
    } else {
      params[field.key] = String(value ?? "").trim();
    }
  }
  return { params, errors };
}

// The allowed range of a number field in words, e.g. "From 2 to 20."
export function describeRange(field: RuleParamField): string {
  if (field.kind !== "number") return "";
  const unit = field.unit === "EUR" ? " EUR" : "";
  const format = (n: number) => `${n.toLocaleString("en-GB")}${unit}`;
  const low =
    field.minimum !== undefined
      ? `from ${format(field.minimum)}`
      : field.exclusiveMinimum !== undefined
        ? `above ${format(field.exclusiveMinimum)}`
        : "";
  const high =
    field.maximum !== undefined
      ? `up to ${format(field.maximum)}`
      : field.exclusiveMaximum !== undefined
        ? `below ${format(field.exclusiveMaximum)}`
        : "";
  const range = [low, high].filter(Boolean).join(" ");
  const whole = field.integer ? "Whole number" : "";
  const text = [whole, range].filter(Boolean).join(", ");
  return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}.` : "";
}

// A parameter value as short text, for history and comparisons.
export function formatParam(value: unknown): string {
  if (Array.isArray(value)) return value.length ? value.join(", ") : "none";
  if (typeof value === "number") return value.toLocaleString("en-GB");
  return String(value);
}

// The parameters that differ between two versions, as "key: before → after".
export function changedParams(
  fields: RuleParamField[],
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { title: string; from: string; to: string }[] {
  return fields
    .filter((field) => JSON.stringify(before[field.key]) !== JSON.stringify(after[field.key]))
    .map((field) => ({
      title: field.title,
      from: formatParam(before[field.key]),
      to: formatParam(after[field.key]),
    }));
}
