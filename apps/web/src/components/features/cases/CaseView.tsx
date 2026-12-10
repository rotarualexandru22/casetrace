"use client";

import { LinkedCustomers } from "@/components/features/links/LinkedCustomers";
import { linkApi } from "@/lib/link-api";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { WorkflowLine } from "@/components/features/workflow/WorkflowLine";
import { caseStations } from "@/components/features/workflow/stations";
import { InvestigationSection } from "@/components/features/investigation/InvestigationSection";
import { CaseSubmissions } from "@/components/features/qa/CaseSubmissions";
import { RfiSection } from "@/components/features/rfis/RfiSection";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { useSession } from "@/hooks/use-session";
import { useSlow } from "@/hooks/use-slow";
import { caseApi } from "@/lib/case-api";
import { ApiError } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { CaseActions } from "./CaseActions";
import { CaseAlerts } from "./CaseAlerts";
import { CaseAudit } from "./CaseAudit";
import { PriorityBadge, SlaBadge } from "./CaseBadges";
import { CaseNotes } from "./CaseNotes";
import { CaseProfile } from "./CaseProfile";
import { CaseSars } from "./CaseSars";
import { CaseTimeline } from "./CaseTimeline";
import { CASE_STATUS_LABELS, caseReference } from "./labels";
import { useCaseChange } from "./use-case-change";

// The workbench for one case.
export function CaseView({ caseId }: { caseId: number }) {
  const session = useSession();
  const query = useQuery({ queryKey: ["case", caseId], queryFn: () => caseApi.detail(caseId) });
  const save = useCaseChange(caseId);
  const slow = useSlow(query.isFetching);
  const user = session.data;
  const item = query.data;
  const missing = query.error instanceof ApiError && query.error.status === 404;

  if (!user || !item) {
    return (
      <div className="flex flex-col items-start gap-3 p-4">
        {query.isError ? (
          <Notice
            tone="error"
            action={
              missing ? (
                <Link href="/cases" className="font-semibold underline">
                  Back to cases
                </Link>
              ) : (
                <Button onClick={() => void query.refetch()}>Retry</Button>
              )
            }
          >
            {missing ? "This case does not exist." : query.error.message}
          </Notice>
        ) : (
          <Spinner label="Loading case" />
        )}
        {slow && <ServerNotice />}
      </div>
    );
  }

  const canWork =
    user.role === "analyst" &&
    item.assigneeId === user.id &&
    ["open", "in_progress", "pending_rfi"].includes(item.status);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title={`${caseReference(item.id)} · ${item.customer.name}`}
        context={`${CASE_STATUS_LABELS[item.status]} · owner ${item.assigneeName} · opened ${formatDate(item.openedAt)} · due ${formatDate(item.slaDueAt)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={item.priority} />
            <SlaBadge item={item} now={query.dataUpdatedAt} />
            <Link href="/cases" className="underline">
              All cases
            </Link>
          </div>
        }
      />
      <CaseActions item={item} user={user} save={save} />
      <div
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto px-6 pt-4 pb-8"
        tabIndex={0}
        role="region"
        aria-label="Case file"
      >
        <div className="rounded-md border border-rule-hair bg-paper px-6 pt-5 pb-4">
          <WorkflowLine label="Where this case stands" stations={caseStations(item)} size="full" />
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0 rounded-md border border-rule-hair bg-paper pb-6 xl:order-1">
            <CaseSars caseId={item.id} />
            {canWork && item.status !== "open" && <InvestigationSection item={item} save={save} />}
            <CaseSubmissions item={item} user={user} save={save} />
            <CaseAlerts alerts={item.alerts} user={user} />
            <RfiSection item={item} canWork={canWork} save={save} />
            <CaseNotes item={item} canWrite={canWork} save={save} />
            <CaseTimeline caseId={item.id} />
            <CaseAudit caseId={item.id} />
          </div>
          <aside
            aria-label="Subject"
            className="min-w-0 rounded-md border border-rule-hair bg-paper pb-6 xl:order-2"
          >
            <CaseProfile profile={item.profile} />
            <LinkedCustomers
              queryKey={["case-links", item.id]}
              load={() => linkApi.forCase(item.id)}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
