"use client";

import { useQuery } from "@tanstack/react-query";
import { TransactionRows } from "@/components/features/cases/TransactionRows";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { caseApi } from "@/lib/case-api";
import { formatDate } from "@/lib/format";

// What has happened on the customer's accounts since the RFI, reviewed before deciding.
export function RfiActivityReview({ caseId, rfiId }: { caseId: number; rfiId: number }) {
  const activity = useQuery({
    queryKey: ["rfi-activity", caseId, rfiId],
    queryFn: () => caseApi.rfiActivity(caseId, rfiId),
  });
  const data = activity.data;

  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-xs font-semibold">Account activity review</h4>
      {activity.isPending && <Spinner label="Loading activity" />}
      {activity.isError && (
        <Notice
          tone="error"
          action={<Button onClick={() => void activity.refetch()}>Retry</Button>}
        >
          {activity.error.message}
        </Notice>
      )}
      {data && (
        <>
          <p className="text-ink-secondary">
            Since {formatDate(data.since)}: {data.transactionCount} transactions, {data.alertCount}{" "}
            new alerts.
            {!data.sinceRfi &&
              data.transactions.length > 0 &&
              " The synthetic data ends earlier, so the first transactions after the flagged period are shown instead."}
          </p>
          {data.transactions.length > 0 && <TransactionRows rows={data.transactions} />}
        </>
      )}
    </div>
  );
}
