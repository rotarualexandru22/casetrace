"use client";

import type { CaseDetail, SessionUser } from "@casetrace/shared";
import { useQuery } from "@tanstack/react-query";
import { CaseSection } from "@/components/features/cases/CaseSection";
import type { SaveCase } from "@/components/features/cases/use-case-change";
import { OUTCOME_LABELS } from "@/components/features/investigation/labels";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { Spinner } from "@/components/ui/Spinner";
import { caseApi } from "@/lib/case-api";
import { formatDateTime } from "@/lib/format";
import { ReviewForm } from "./ReviewForm";
import { ReviewResult } from "./ReviewResult";
import { SubmissionBody } from "./SubmissionBody";

// Every version sent to QA, the newest open while it waits, and the review form for QA.
export function CaseSubmissions({
  item,
  user,
  save,
}: {
  item: CaseDetail;
  user: SessionUser;
  save: SaveCase;
}) {
  const query = useQuery({
    queryKey: ["submissions", item.id],
    queryFn: () => caseApi.submissions(item.id),
  });
  const data = query.data;
  const waiting = item.status === "pending_qa";
  if (data && !data.submissions.length) return null;

  return (
    <CaseSection title={waiting ? "QA review" : "Submissions to QA"}>
      {query.isPending && <Spinner label="Loading submissions" />}
      {query.isError && (
        <Notice tone="error" action={<Button onClick={() => void query.refetch()}>Retry</Button>}>
          {query.error.message}
        </Notice>
      )}
      {data?.submissions.map((submission, index) => {
        const latest = index === 0;
        return (
          <div key={submission.id} className="flex flex-col gap-2">
            {submission.review && <ReviewResult review={submission.review} />}
            <details open={latest && waiting}>
              <summary className="cursor-pointer font-semibold">
                Version {submission.version}: {OUTCOME_LABELS[submission.snapshot.outcome]}, sent by{" "}
                {submission.submittedByName}, {formatDateTime(submission.submittedAt)} UTC
              </summary>
              <div className="pt-3">
                <SubmissionBody snapshot={submission.snapshot} />
              </div>
            </details>
            {latest && waiting && !data.reviewBlock && (
              <ReviewForm
                key={submission.id}
                caseId={item.id}
                submissionId={submission.id}
                save={save}
              />
            )}
            {latest && waiting && data.reviewBlock && user.role === "qa" && (
              <Notice>{data.reviewBlock}</Notice>
            )}
          </div>
        );
      })}
    </CaseSection>
  );
}
