"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { PriorityBadge, SlaBadge } from "@/components/features/cases/CaseBadges";
import { caseReference } from "@/components/features/cases/labels";
import { OUTCOME_LABELS } from "@/components/features/investigation/labels";
import { PageHeader } from "@/components/layout/PageHeader";
import { ServerNotice } from "@/components/layout/ServerNotice";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Notice } from "@/components/ui/Notice";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { Table, Td, Th } from "@/components/ui/Table";
import { useSlow } from "@/hooks/use-slow";
import { caseApi } from "@/lib/case-api";
import { formatDateTime } from "@/lib/format";
import { PAGE_SIZES } from "@/lib/queue-params";

// Cases waiting for a QA decision, the longest waiting first.
export function ReviewQueue() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  const search = new URLSearchParams({ page: String(page), pageSize: String(pageSize) }).toString();
  const query = useQuery({
    queryKey: ["reviews", search],
    queryFn: () => caseApi.reviewQueue(search),
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
  });
  const slow = useSlow(query.isFetching);
  const data = query.data;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        title="QA review"
        context="Cases waiting for a decision, longest waiting first."
      />
      <div className="min-h-0 flex-1 overflow-auto bg-paper">
        {slow && (
          <div className="px-6 py-4">
            <ServerNotice />
          </div>
        )}
        {query.isPending && (
          <div className="px-6 py-4">
            <Spinner label="Loading the review queue" />
          </div>
        )}
        {query.isError && (
          <div className="px-6 py-4">
            <Notice
              tone="error"
              action={<Button onClick={() => void query.refetch()}>Retry</Button>}
            >
              {query.error.message}
            </Notice>
          </div>
        )}
        {data && data.total === 0 && <EmptyState title="No case is waiting for review." />}
        {data && data.data.length > 0 && (
          <Table>
            <thead>
              <tr>
                <Th className="pl-6">Case</Th>
                <Th>Customer</Th>
                <Th>Proposed outcome</Th>
                <Th>Priority</Th>
                <Th>SLA</Th>
                <Th className="text-right">Version</Th>
                <Th>Sent (UTC)</Th>
                <Th>Owner</Th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((row) => (
                <tr key={row.caseId} className="hover:bg-band">
                  <Td className="pl-6 whitespace-nowrap">
                    <Link
                      href={`/cases/${row.caseId}`}
                      className="font-mono text-xs font-medium underline"
                    >
                      {caseReference(row.caseId, row.originAlertId)}
                    </Link>
                  </Td>
                  <Td>{row.customerName}</Td>
                  <Td>{OUTCOME_LABELS[row.outcome]}</Td>
                  <Td>
                    <PriorityBadge priority={row.priority} />
                  </Td>
                  <Td>
                    <SlaBadge item={row} now={query.dataUpdatedAt} />
                  </Td>
                  <Td className="text-right">{row.version}</Td>
                  <Td className="whitespace-nowrap">{formatDateTime(row.submittedAt)}</Td>
                  <Td className="whitespace-nowrap">{row.ownerName}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
      {data && data.total > 0 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={data.total}
          pageSizes={PAGE_SIZES}
          onPage={setPage}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}
