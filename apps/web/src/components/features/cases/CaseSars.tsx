"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { SarDocument } from "@/components/features/sars/SarDocument";
import { SAR_SOURCE_LABELS, sarReference } from "@/components/features/sars/labels";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { formatDate } from "@/lib/format";
import { sarApi } from "@/lib/sar-api";
import { CaseSection } from "./CaseSection";

// The SARs the case investigates, each expandable to its full text.
export function CaseSars({ caseId }: { caseId: number }) {
  const query = useQuery({
    queryKey: ["case-sars", caseId],
    queryFn: () => sarApi.forCase(caseId),
  });
  const sars = query.data?.data ?? [];

  return (
    <CaseSection title={query.data ? `SARs (${sars.length})` : "SARs"}>
      {query.isPending && <Spinner label="Loading SARs" />}
      {query.isError && (
        <Notice tone="error" action={<Button onClick={() => void query.refetch()}>Retry</Button>}>
          The SARs could not be loaded.
        </Notice>
      )}
      {query.data && sars.length === 0 && (
        <p className="text-ink-secondary">This case was opened before SARs were introduced.</p>
      )}
      {sars.map((sar, index) => (
        <details key={sar.id} open={index === 0} className="border-b border-rule-hair py-2">
          <summary className="cursor-pointer">
            <span className="font-mono text-xs font-medium">{sarReference(sar.id)}</span>{" "}
            <span className="font-semibold">{SAR_SOURCE_LABELS[sar.source]}</span>
            <span className="text-ink-secondary">
              {sar.submittedAt && ` · filed ${formatDate(sar.submittedAt)}`}
            </span>
          </summary>
          <div className="flex flex-col gap-2 pt-2">
            <SarDocument sar={sar} />
            <Link href={`/sars/${sar.id}`} className="underline">
              Open {sarReference(sar.id)}
            </Link>
          </div>
        </details>
      ))}
    </CaseSection>
  );
}
