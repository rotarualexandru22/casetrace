"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";
import { CaseSection } from "@/components/features/cases/CaseSection";
import { CaseTable } from "@/components/features/cases/CaseTable";
import { SarTable } from "@/components/features/sars/SarTable";
import { TakeNextButton } from "@/components/features/sars/TakeNextButton";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { useSession } from "@/hooks/use-session";
import { useSlow } from "@/hooks/use-slow";
import { caseApi } from "@/lib/case-api";
import { sarApi } from "@/lib/sar-api";

const CASES = "assignee=me&active=true&pageSize=100";
const MY_SARS = "view=todo&pageSize=100";

// Loading and failure states shared by both blocks.
function Loaded({
  query,
  label,
  children,
}: {
  query: UseQueryResult<unknown>;
  label: string;
  children: ReactNode;
}) {
  if (query.isPending) return <Spinner label={`Loading ${label}`} />;
  if (query.isError) {
    return (
      <Notice tone="error" action={<Button onClick={() => void query.refetch()}>Retry</Button>}>
        {query.error.message}
      </Notice>
    );
  }
  return children;
}

// The analyst's backlog: unfinished cases first, then SARs waiting for a step, then new work.
export function MyWork() {
  const user = useSession().data;
  const enabled = user?.role === "analyst";
  const cases = useQuery({
    queryKey: ["cases", CASES],
    queryFn: () => caseApi.list(CASES),
    enabled,
  });
  const sars = useQuery({
    queryKey: ["sars", MY_SARS],
    queryFn: () => sarApi.list(MY_SARS),
    enabled,
  });
  const slow = useSlow(cases.isFetching || sars.isFetching);
  const waiting = sars.data?.data ?? [];
  const rows = cases.data?.data ?? [];

  if (!user) return null;
  if (!enabled) {
    return (
      <div className="px-6 py-4">
        <Notice
          tone="caution"
          action={
            <Link href="/cases" className="font-semibold underline">
              All cases
            </Link>
          }
        >
          Only analysts have a backlog.
        </Notice>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title="My work"
        context="Finish open cases first, by due date; then take new work."
        actions={<TakeNextButton />}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto px-6 pt-4 pb-8">
        {slow && (
          <div>
            <ServerNotice />
          </div>
        )}
        <div className="rounded-md border border-rule-hair bg-paper pb-4">
          <CaseSection title={`Open cases (${cases.data?.total ?? 0})`}>
            <Loaded query={cases} label="cases">
              {rows.length ? (
                <div className="-mx-6">
                  <CaseTable rows={rows} now={cases.dataUpdatedAt} />
                </div>
              ) : (
                <p className="text-ink-secondary">No case is waiting for you.</p>
              )}
            </Loaded>
          </CaseSection>
        </div>
        <div className="rounded-md border border-rule-hair bg-paper pb-4">
          <CaseSection title={`SARs to open or finish (${sars.data?.total ?? 0})`}>
            <Loaded query={sars} label="SARs">
              {waiting.length ? (
                <div className="-mx-6">
                  <SarTable rows={waiting} />
                </div>
              ) : (
                <p className="text-ink-secondary">
                  No SAR is waiting for you. Take the next one from the queue.
                </p>
              )}
            </Loaded>
          </CaseSection>
        </div>
      </div>
    </div>
  );
}
