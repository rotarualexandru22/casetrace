import { QA_CHECKS, type Submission } from "@casetrace/shared";
import { formatDateTime } from "@/lib/format";
import { QA_CHECK_LABELS, QA_RESULT_LABELS, RETURN_REASON_LABELS } from "./labels";

// QA's decision on one submission.
export function ReviewResult({ review }: { review: NonNullable<Submission["review"]> }) {
  const failed = QA_CHECKS.filter((check) => review.checklist[check] === "fail");
  return (
    <div className="flex max-w-3xl flex-col gap-1">
      <p className="font-semibold">
        {QA_RESULT_LABELS[review.result]} by {review.reviewerName},{" "}
        {formatDateTime(review.reviewedAt)} UTC
      </p>
      {review.reasons.length > 0 && (
        <p>Reasons: {review.reasons.map((reason) => RETURN_REASON_LABELS[reason]).join(", ")}.</p>
      )}
      {failed.length > 0 && (
        <p>Failed checks: {failed.map((check) => QA_CHECK_LABELS[check]).join("; ")}.</p>
      )}
      {review.comment && <p className="whitespace-pre-wrap">{review.comment}</p>}
    </div>
  );
}
