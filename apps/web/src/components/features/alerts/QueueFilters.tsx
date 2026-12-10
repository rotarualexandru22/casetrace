import { ALERT_STATUSES, type Rule } from "@casetrace/shared";
import { Button } from "@/components/ui/Button";
import { CloseIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { formatDate } from "@/lib/format";
import { DEFAULT_QUEUE, isReversedRange, type QueueState } from "@/lib/queue-params";
import { STATUS_LABELS, TYPOLOGY_LABELS } from "./labels";

const STATUS_OPTIONS = [
  ...ALERT_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] })),
  { value: "all", label: "All states" },
];
const SCORE_OPTIONS = [
  { value: "", label: "Any score" },
  ...[50, 60, 70, 80, 90].map((n) => ({ value: String(n), label: `${n} and above` })),
];
const OWNER_OPTIONS = [
  { value: "", label: "Anyone" },
  { value: "me", label: "Me" },
  { value: "none", label: "Unassigned" },
];

const FILTER_KEYS = ["status", "rule", "minScore", "from", "to", "assignee"] as const;

export function hasFilters(state: QueueState): boolean {
  return FILTER_KEYS.some((key) => state[key] !== DEFAULT_QUEUE[key]);
}

export const clearedFilters: Partial<QueueState> = Object.fromEntries(
  FILTER_KEYS.map((key) => [key, DEFAULT_QUEUE[key]]),
);

export function QueueFilters({
  state,
  rules,
  onChange,
}: {
  state: QueueState;
  rules: Rule[];
  onChange: (patch: Partial<QueueState>) => void;
}) {
  const ruleLabel = (code: string) => {
    const rule = rules.find((item) => item.code === code);
    return rule ? TYPOLOGY_LABELS[rule.typology] : code;
  };
  const ruleOptions = [
    { value: "", label: "All rules" },
    ...rules.map((rule) => ({ value: rule.code, label: TYPOLOGY_LABELS[rule.typology] })),
  ];

  // Each active filter, written out and removable on its own.
  const chips: [string, Partial<QueueState>][] = [];
  if (state.status !== DEFAULT_QUEUE.status) {
    const label = state.status === "all" ? "All states" : STATUS_LABELS[state.status];
    chips.push([label, { status: DEFAULT_QUEUE.status }]);
  }
  if (state.rule) chips.push([ruleLabel(state.rule), { rule: undefined }]);
  if (state.minScore) chips.push([`Score ${state.minScore}+`, { minScore: undefined }]);
  if (state.from) chips.push([`Active from ${formatDate(state.from)}`, { from: undefined }]);
  if (state.to) chips.push([`Active until ${formatDate(state.to)}`, { to: undefined }]);
  if (state.assignee) {
    chips.push([state.assignee === "me" ? "Owned by me" : "Unassigned", { assignee: undefined }]);
  }

  return (
    <div
      role="search"
      aria-label="Filter alerts"
      className="border-b border-rule-hair bg-desk px-6 pt-2.5 pb-3"
    >
      <div className="flex flex-wrap items-end gap-3">
        <Select
          id="filter-status"
          label="Review state"
          fieldClassName="w-44"
          options={STATUS_OPTIONS}
          value={state.status}
          onChange={(e) => onChange({ status: e.target.value as QueueState["status"] })}
        />
        <Select
          id="filter-rule"
          label="Rule"
          fieldClassName="w-44"
          options={ruleOptions}
          value={state.rule ?? ""}
          onChange={(e) => onChange({ rule: e.target.value || undefined })}
        />
        <Select
          id="filter-score"
          label="Minimum score"
          fieldClassName="w-32"
          options={SCORE_OPTIONS}
          value={state.minScore ? String(state.minScore) : ""}
          onChange={(e) => onChange({ minScore: Number(e.target.value) || undefined })}
        />
        <Input
          id="filter-from"
          label="Activity from (UTC)"
          type="date"
          fieldClassName="w-36"
          value={state.from ?? ""}
          onChange={(e) => onChange({ from: e.target.value || undefined })}
        />
        <Input
          id="filter-to"
          label="Activity to (UTC)"
          type="date"
          fieldClassName="w-36"
          value={state.to ?? ""}
          onChange={(e) => onChange({ to: e.target.value || undefined })}
          error={isReversedRange(state) ? "Ends before it starts." : undefined}
        />
        <Select
          id="filter-owner"
          label="Owner"
          fieldClassName="w-32"
          options={OWNER_OPTIONS}
          value={state.assignee ?? ""}
          onChange={(e) =>
            onChange({ assignee: (e.target.value || undefined) as QueueState["assignee"] })
          }
        />
      </div>
      {chips.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {chips.map(([label, patch]) => (
            <Button
              key={label}
              size="sm"
              onClick={() => onChange(patch)}
              aria-label={`Remove filter: ${label}`}
            >
              {label}
              <CloseIcon />
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => onChange(clearedFilters)}>
            Clear all
          </Button>
        </div>
      )}
    </div>
  );
}
