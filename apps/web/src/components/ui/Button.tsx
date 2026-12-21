import type { ComponentProps } from "react";
import { Spinner } from "./Spinner";

const variants = {
  primary:
    "border-accent bg-accent text-on-accent shadow-[0_1px_2px_rgb(13_18_38/0.18)] hover:border-accent-hover hover:bg-accent-hover",
  secondary: "border-rule-control bg-paper text-ink hover:border-ink-secondary hover:bg-band",
  danger: "border-red bg-red text-on-red hover:brightness-110",
  ghost: "border-transparent text-ink hover:bg-band",
  nav: "border-transparent text-on-nav hover:bg-nav-active",
  // A framed action on the midnight shell: a faint fill and rule that brighten on hover.
  navOutline:
    "border-on-nav-muted/30 bg-nav-active/60 text-on-nav hover:border-on-nav-muted/60 hover:bg-nav-active",
};

const sizes = {
  md: "h-8 px-3.5",
  sm: "h-6 px-2.5 text-xs",
  // A square for a lone icon; the button still needs an aria-label.
  icon: "size-8",
  // A tighter square that hugs its 16px icon, for compact toolbars.
  iconSm: "size-7",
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
  // A radius passed in replaces the 4px default; two radius classes would not override by order.
  const radius = /(^|\s)rounded-/.test(className) ? "" : "rounded-sm";
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 ${radius} border font-semibold whitespace-nowrap transition-[background-color,border-color,color] duration-150 ease-out active:translate-y-px disabled:pointer-events-none disabled:opacity-55 aria-disabled:opacity-55 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}
