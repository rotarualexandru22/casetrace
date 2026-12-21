// A busy indicator; pair it with text or an accessible label. `lg` is a cobalt arc on a hairline track.
export function Spinner({ label, size = "sm" }: { label?: string; size?: "sm" | "lg" }) {
  return (
    <span role={label ? "status" : undefined} className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className={`animate-spin rounded-full ${
          size === "lg"
            ? "size-10 border-[3px] border-rule-hair border-t-accent"
            : "size-3.5 border-2 border-current border-r-transparent"
        }`}
      />
      {label}
    </span>
  );
}
