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
      className="min-h-0 flex-1 overflow-auto pb-8"
    >
      <div className="border-b border-rule-hair px-6 pt-4 pb-4">
        <WorkflowLine
          label="Where this SAR stands"
          stations={sarStations(sar)}
          className="max-w-4xl"
        />
      </div>
      <div className="px-6 pt-5">
        {sar.status === "draft" ? (
          <SarEditor sar={sar} user={user} save={save} />
        ) : (
          <SarDocument sar={sar} />
        )}
      </div>
      <div className="max-w-3xl">
        <LinkedCustomers queryKey={["sar-links", sar.id]} load={() => linkApi.forSar(sar.id)} />
      </div>
    </div>
  );
}
