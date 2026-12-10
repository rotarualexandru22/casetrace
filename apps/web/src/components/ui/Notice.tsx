import type { ReactNode } from "react";
import { NoticeIcon } from "./icons";

const tones = {
  caution: "border-ochre/40 bg-ochre-wash",
  error: "border-red/40 bg-red-wash",
};

// A caveat or failure shown beside the content it concerns, with an optional recovery action.
export function Notice({
  tone = "caution",
  action,
  children,
}: {
  tone?: keyof typeof tones;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-ink ${tones[tone]}`}
    >
      <span className={tone === "error" ? "text-red" : "text-ochre"}>
        <NoticeIcon />
      </span>
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}
