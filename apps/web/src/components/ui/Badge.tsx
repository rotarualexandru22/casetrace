import type { ReactNode } from "react";

const tones = {
  neutral: "border-rule-control text-ink",
  red: "border-red bg-red-wash text-red",
  blue: "border-blue bg-blue-wash text-blue",
  ochre: "border-ochre bg-ochre-wash text-ochre",
};

// An outlined text stamp; the words carry the meaning, the tone only supports it.
export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block rounded-xs border px-1.5 text-xs font-semibold whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
