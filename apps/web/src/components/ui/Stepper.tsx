import { Fragment } from "react";
import { ReviewIcon } from "./icons";

export interface Step {
  name: string;
  done: boolean;
}

// Numbered pill steps joined by short connectors: a tick when done, a cobalt ring on the current one.
export function Stepper({
  label,
  steps,
  current,
  onSelect,
}: {
  label: string;
  steps: Step[];
  current: string;
  onSelect: (name: string) => void;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-1">
      {steps.map(({ name, done }, index) => {
        const isCurrent = current === name;
        return (
          <Fragment key={name}>
            {index > 0 && (
              <span
                aria-hidden="true"
                className={`hidden h-0.5 w-5 rounded-full sm:block ${done || isCurrent ? "bg-accent" : "bg-rule-hair"}`}
              />
            )}
            <button
              type="button"
              aria-current={isCurrent ? "step" : undefined}
              onClick={() => onSelect(name)}
              className={`inline-flex h-8 cursor-pointer items-center gap-2 rounded-full py-1 pr-3.5 pl-1 transition-colors duration-150 ${
                isCurrent
                  ? "bg-selected font-bold text-ink"
                  : "text-ink-secondary hover:bg-band hover:text-ink"
              }`}
            >
              <span
                aria-hidden="true"
                className={`grid size-6 place-items-center rounded-full text-xs font-bold ${
                  done
                    ? "bg-accent text-on-accent"
                    : isCurrent
                      ? "border-2 border-accent bg-paper text-accent"
                      : "border border-rule-control bg-paper"
                }`}
              >
                {done ? <ReviewIcon /> : index + 1}
              </span>
              <span className="sr-only">{index + 1}. </span>
              {name}
              {done && <span className="sr-only"> · done</span>}
            </button>
          </Fragment>
        );
      })}
    </nav>
  );
}
