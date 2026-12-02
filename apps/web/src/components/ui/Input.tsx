import type { ComponentProps, ReactNode } from "react";
import { controlClasses, Field } from "./Field";

type Props = ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  fieldClassName?: string;
  trailing?: ReactNode;
};

export function Input({ id, label, error, hint, fieldClassName, trailing, ...props }: Props) {
  return (
    <Field id={id} label={label} error={error} hint={hint} className={fieldClassName}>
      <div className="flex gap-1">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`${controlClasses} h-8`}
          {...props}
        />
        {trailing}
      </div>
    </Field>
  );
}
