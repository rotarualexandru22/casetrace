import type { ComponentProps } from "react";
import { controlClasses, Field } from "./Field";

type Props = ComponentProps<"textarea"> & {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
};

export function Textarea({ id, label, error, hint, ...props }: Props) {
  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={`${controlClasses} py-1.5`}
        {...props}
      />
    </Field>
  );
}
