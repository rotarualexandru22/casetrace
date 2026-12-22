import type { ComponentProps } from "react";

// A bounded sheet for standalone content such as the login form; tables do not go in cards.
export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div className={`rounded-md border border-rule-hair bg-paper p-6 ${className}`} {...props} />
  );
}
