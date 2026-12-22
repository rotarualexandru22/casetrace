import type { ReactNode } from "react";

const tones = {
  neutral: "border-rule-control bg-paper text-ink",
  red: "border-red/40 bg-red-wash text-red",
  blue: "border-blue/40 bg-blue-wash text-blue",
  ochre: "border-ochre/40 bg-ochre-wash text-ochre",
  green: "border-green/40 bg-green-wash text-green",
  signal: "border-amber bg-amber text-on-amber",
  nav: "border-on-nav-muted text-on-nav tracking-[0.06em] uppercase",
};

// A pill-shaped text stamp; the words carry the meaning, the tone only supports it.
export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex h-5 items-center rounded-full border px-2 text-xs font-semibold whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
