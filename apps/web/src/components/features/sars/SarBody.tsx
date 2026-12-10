"use client";

import type { SarDetail, SessionUser } from "@casetrace/shared";
import { LinkedCustomers } from "@/components/features/links/LinkedCustomers";
import { useKeptFocus } from "@/hooks/use-kept-focus";
import { linkApi } from "@/lib/link-api";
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
      className="min-h-0 flex-1 overflow-auto p-4 pb-8"
    >
      {sar.status === "draft" ? (
        <SarEditor sar={sar} user={user} save={save} />
      ) : (
        <SarDocument sar={sar} />
      )}
      {/* Cancels the region's side padding, since the section brings its own. */}
      <div className="-mx-4 max-w-3xl">
        <LinkedCustomers queryKey={["sar-links", sar.id]} load={() => linkApi.forSar(sar.id)} />
      </div>
    </div>
  );
}
