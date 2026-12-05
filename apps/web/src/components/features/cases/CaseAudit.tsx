"use client";

import type { AuditEntry } from "@casetrace/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { sarReference } from "@/components/features/sars/labels";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { Table, Td, Th } from "@/components/ui/Table";
import { caseApi } from "@/lib/case-api";
import { alertReference, formatDateTime } from "@/lib/format";
import { PAGE_SIZES } from "@/lib/queue-params";
import { actionLabel } from "./audit-labels";
import { CaseSection } from "./CaseSection";
import { caseReference } from "./labels";

const REFERENCES: Record<AuditEntry["entityType"], (id: number) => string> = {
  case: caseReference,
  sar: sarReference,
  alert: alertReference,
};

// The audit trail of the case, its SARs and its alerts, newest first.
export function CaseAudit({ caseId }: { caseId: number }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  const search = new URLSearchParams({ page: String(page), pageSize: String(pageSize) }).toString();
  const query = useQuery({
    queryKey: ["case-audit", caseId, search],
    queryFn: () => caseApi.audit(caseId, search),
    placeholderData: keepPreviousData,
  });
  const data = query.data;

  return (
    <CaseSection title="Audit trail">
      {query.isPending && <Spinner label="Loading the audit trail" />}
      {query.isError && (
        <Notice tone="error" action={<Button onClick={() => void query.refetch()}>Retry</Button>}>
          {query.error.message}
        </Notice>
      )}
      {data && (
        <>
          <div className="overflow-x-auto">
            <Table>
              <thead>
                <tr>
                  <Th>When (UTC)</Th>
                  <Th>Who</Th>
                  <Th>What</Th>
                  <Th>Record</Th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((entry) => (
                  <tr key={entry.id}>
                    <Td className="whitespace-nowrap">{formatDateTime(entry.at)}</Td>
                    <Td className="whitespace-nowrap">{entry.actorName ?? "System"}</Td>
                    <Td>{actionLabel(entry.action)}</Td>
                    <Td className="font-mono text-xs">
                      {REFERENCES[entry.entityType](entry.entityId)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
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
