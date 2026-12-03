"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { PriorityBadge } from "@/components/features/cases/CaseBadges";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { useKeptFocus } from "@/hooks/use-kept-focus";
import { useSession } from "@/hooks/use-session";
import { useSlow } from "@/hooks/use-slow";
import { ApiError } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { sarApi } from "@/lib/sar-api";
import { SAR_SOURCE_LABELS, SAR_STATUS_LABELS, sarReference } from "./labels";
import { SarActions } from "./SarActions";
import { SarDocument } from "./SarDocument";
import { SarEditor } from "./SarEditor";
import { useSarChange } from "./use-sar-change";

// One SAR: the author's editable draft, or the filed document with its next step.
export function SarView({ sarId }: { sarId: number }) {
  const user = useSession().data;
  const query = useQuery({
    queryKey: ["sar", sarId],
    queryFn: () => sarApi.detail(sarId),
    // A background refetch must not replace what the author is typing.
    refetchOnWindowFocus: false,
  });
  const save = useSarChange(sarId);
  const slow = useSlow(query.isFetching);
  const body = useKeptFocus<HTMLDivElement>();
  const sar = query.data;
  const missing = query.error instanceof ApiError && query.error.status === 404;

  if (!user || !sar) {
    return (
      <div className="flex flex-col items-start gap-3 p-4">
        {query.isError ? (
          <Notice
            tone="error"
            action={
              missing ? (
                <Link href="/sars" className="font-semibold underline">
                  Back to SARs
                </Link>
              ) : (
                <Button onClick={() => void query.refetch()}>Retry</Button>
              )
            }
          >
            {missing ? "This SAR does not exist." : query.error.message}
          </Notice>
        ) : (
          <Spinner label="Loading SAR" />
        )}
        {slow && <ServerNotice />}
      </div>
    );
  }

  const draft = sar.status === "draft";
  const filed = sar.submittedAt ? ` · filed ${formatDate(sar.submittedAt)}` : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-paper">
      <PageHeader
        title={`${sarReference(sar.id)} · ${sar.customer.name}`}
        context={`${SAR_STATUS_LABELS[sar.status]} · from ${SAR_SOURCE_LABELS[sar.source]}${sar.authorName ? ` (${sar.authorName})` : ""}${filed}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={sar.priority} />
            <Link href="/sars" className="underline">
              All SARs
            </Link>
          </div>
        }
      />
      {!draft && <SarActions sar={sar} user={user} save={save} />}
      <div
        ref={body}
        tabIndex={-1}
        role="region"
        aria-label="SAR"
        className="min-h-0 flex-1 overflow-auto p-4 pb-8"
      >
        {draft ? <SarEditor sar={sar} user={user} save={save} /> : <SarDocument sar={sar} />}
      </div>
    </div>
  );
}
