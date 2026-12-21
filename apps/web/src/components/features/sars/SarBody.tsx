"use client";

import type { SarDetail, SessionUser } from "@casetrace/shared";
import { LinkedCustomers } from "@/components/features/links/LinkedCustomers";
import { useKeptFocus } from "@/hooks/use-kept-focus";
import { linkApi } from "@/lib/link-api";
import { WorkflowLine } from "@/components/features/workflow/WorkflowLine";
import { sarStations } from "@/components/features/workflow/stations";
import { SarDocument } from "./SarDocument";
import { SarEditor } from "./SarEditor";
import type { SaveSar } from "./use-sar-change";

// The scrolling body of a SAR; focus stays here when the editor gives way to the filed document.
export function SarBody({ sar, user, save }: { sar: SarDetail; user: SessionUser; save: SaveSar }) {
  const region = useKeptFocus<HTMLDivElement>();
  return (
    <div
      ref={region}
      tabIndex={-1}
      role="region"
      aria-label="SAR"
      className="min-h-0 flex-1 overflow-auto px-6 pt-4 pb-8"
    >
      {/* One centred column on wide screens, so the form is never pushed to the left edge. */}
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        {/* A draft is still being written, so the page is the form alone; the line appears once it is filed. */}
        {sar.status !== "draft" && (
          <div className="rounded-md border border-rule-hair bg-paper px-6 pt-5 pb-4">
            <WorkflowLine label="Where this SAR stands" stations={sarStations(sar)} size="full" />
          </div>
        )}
        <div className="rounded-md border border-rule-hair bg-paper px-6 py-5">
          {sar.status === "draft" ? (
            <SarEditor sar={sar} user={user} save={save} />
          ) : (
            <SarDocument sar={sar} />
          )}
        </div>
        <div className="rounded-md border border-rule-hair bg-paper pb-5">
          <LinkedCustomers queryKey={["sar-links", sar.id]} load={() => linkApi.forSar(sar.id)} />
        </div>
      </div>
    </div>
  );
}
