import type { BacktestFigures, DryRunFigures, Rule } from "@casetrace/shared";
import { formatShare } from "@/lib/format";

export const SEVERITY_LABELS: Record<Rule["severity"], string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

// A rate, or a dash when nothing was flagged or labelled.
export function formatRate(rate: number | null): string {
  return rate === null ? "—" : formatShare(rate);
}

// The rows of a dry run comparison, in reading order: workload, then quality.
export const FIGURE_ROWS: {
  key: keyof DryRunFigures;
  label: string;
  hint?: string;
}[] = [
  { key: "alerts", label: "Alerts over the year" },
  { key: "newAlerts", label: "New alerts on a real run", hint: "Not stored yet." },
  { key: "customersFlagged", label: "Customers flagged" },
  { key: "truePositives", label: "True positives", hint: "Labelled with this typology." },
  { key: "otherTypology", label: "Other typology", hint: "Labelled with another typology." },
  { key: "falsePositives", label: "False positives", hint: "No label." },
  { key: "labelled", label: "Customers labelled with this typology" },
  { key: "precision", label: "Precision" },
  { key: "recall", label: "Recall" },
];

export function figureText(figures: BacktestFigures | DryRunFigures, key: keyof DryRunFigures) {
  const value = (figures as Partial<DryRunFigures>)[key];
  if (value === undefined) return "—";
  if (key === "precision" || key === "recall") return formatRate(value);
  return String(value);
}

// The change between two figures, signed, or empty when equal or undefined.
export function figureChange(
  current: DryRunFigures,
  proposed: DryRunFigures,
  key: keyof DryRunFigures,
): string {
  const before = current[key];
  const after = proposed[key];
  if (before === null || after === null || before === after) return "";
  if (key === "precision" || key === "recall") {
    const points = Math.round((after - before) * 1000) / 10;
    return `${points > 0 ? "+" : ""}${points} pts`;
  }
  const diff = after - before;
  return `${diff > 0 ? "+" : ""}${diff}`;
}

export const PRECISION_NOTE =
  "Counted per customer against the synthetic labels. Precision: flagged customers with any label. Recall: customers labelled with the rule's typology that were flagged.";
