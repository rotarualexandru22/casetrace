"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Notice } from "@/components/ui/Notice";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { caseApi } from "@/lib/case-api";
import { PAGE_SIZES } from "@/lib/queue-params";
import { CaseSection } from "./CaseSection";
import { TransactionRows } from "./TransactionRows";

// The customer's transactions, newest first, with those flagged by the case's alerts highlighted.
export function CaseTimeline({ caseId }: { caseId: number }) {
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    ...(flaggedOnly && { flagged: "true" }),
  }).toString();
  const timeline = useQuery({
    queryKey: ["case-transactions", caseId, query],
    queryFn: () => caseApi.transactions(caseId, query),
    placeholderData: keepPreviousData,
  });
  const data = timeline.data;

  return (
    <CaseSection
      title="Transaction timeline"
      actions={
        <Button
          size="sm"
          aria-pressed={flaggedOnly}
          variant={flaggedOnly ? "secondary" : "ghost"}
          onClick={() => {
            setFlaggedOnly(!flaggedOnly);
            setPage(1);
          }}
        >
          Flagged only
        </Button>
      }
    >
      {timeline.isPending && <Spinner label="Loading transactions" />}
      {timeline.isError && (
        <Notice
          tone="error"
          action={<Button onClick={() => void timeline.refetch()}>Retry</Button>}
        >
          {timeline.error.message}
        </Notice>
      )}
      {data && data.data.length === 0 && (
        <EmptyState title="No transactions to show." className="py-2" />
      )}
      {data && data.data.length > 0 && (
        <>
          <TransactionRows rows={data.data} />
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
        </>
      )}
    </CaseSection>
  );
}
