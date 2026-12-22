import type { ComponentProps, ReactNode } from "react";
import { controlClasses, Field, singleLineClasses } from "./Field";

type Props = ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  fieldClassName?: string;
  // A control beside the field, such as a Search button.
  trailing?: ReactNode;
  // A small control inside the field's right edge; typed text stops before it.
  inset?: ReactNode;
};

export function Input({
  id,
  label,
  error,
  hint,
  fieldClassName,
  trailing,
  inset,
  ...props
}: Props) {
  return (
    <Field id={id} label={label} error={error} hint={hint} className={fieldClassName}>
      <div className="flex gap-1">
        {/* min-w-0 lets the field shrink with its column instead of pushing past it. */}
        <div className="relative min-w-0 flex-1">
          <input
            id={id}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || hint ? `${id}-note` : undefined}
            className={`${controlClasses} ${singleLineClasses} min-w-0 text-ellipsis ${inset ? "pr-9" : ""}`}
            {...props}
          />
          {inset && <div className="absolute inset-y-0 right-0.5 flex items-center">{inset}</div>}
        </div>
        {trailing}
      </div>
    </Field>
  );
}
