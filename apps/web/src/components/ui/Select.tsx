import type { ComponentProps } from "react";
import { controlClasses, Field, singleLineClasses } from "./Field";

type Props = ComponentProps<"select"> & {
  id: string;
  label: string;
  error?: string | undefined;
  options: readonly { value: string; label: string }[];
  fieldClassName?: string;
};

export function Select({ id, label, error, options, fieldClassName, ...props }: Props) {
  return (
    <Field id={id} label={label} error={error} className={fieldClassName}>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-note` : undefined}
        className={`${controlClasses} ${singleLineClasses} cursor-pointer`}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}
