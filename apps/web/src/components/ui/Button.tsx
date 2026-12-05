import type { ComponentProps } from "react";
import { Spinner } from "./Spinner";

const variants = {
  primary: "border-accent bg-accent text-on-accent hover:border-accent-hover hover:bg-accent-hover",
  secondary: "border-rule-control bg-paper text-ink hover:bg-selected",
  danger: "border-red bg-red text-on-red hover:brightness-110",
  ghost: "border-transparent text-ink hover:bg-selected",
};

const sizes = {
  md: "h-8 px-3",
  sm: "h-6 px-2 text-xs",
};

export type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  busy?: boolean;
};

export function Button({
  variant = "secondary",
  size = "md",
  busy = false,
  className = "",
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-xs border font-semibold whitespace-nowrap transition-colors active:translate-y-px disabled:pointer-events-none disabled:opacity-55 aria-disabled:opacity-55 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}
