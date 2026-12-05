import type { QaReviewRequest, SessionUser } from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { moveCase } from "../cases/case-change.js";
import { lockCase } from "../cases/case-repository.js";
import { getCaseDetail } from "../cases/case-service.js";
import { reviewBlock } from "./review-policy.js";
import { findLatestSubmission, insertReview, listSarAuthorIds } from "./review-repository.js";

// Records QA's decision: approval closes the case with the proposed outcome, a return reopens it.
export async function reviewCase(
  ctx: AppContext,
  caseId: number,
  reviewer: SessionUser,
  request: QaReviewRequest,
) {
  await ctx.db.transaction(async (tx) => {
    const current = await lockCase(tx, caseId);
    if (!current) throw HttpError.notFound("Case not found.");
    const blocked = reviewBlock(reviewer, {
      status: current.status,
      ownerId: current.assigneeId,
      sarAuthorIds: await listSarAuthorIds(tx, caseId),
    });
    if (blocked) throw new HttpError(409, "review_not_allowed", blocked);
    const submission = await findLatestSubmission(tx, caseId);
    if (!submission || submission.id !== request.submissionId) {
      throw new HttpError(
        409,
        "stale_submission",
        "A newer submission is waiting. Review that one.",
      );
    }

    const { checklist, result, reasons, comment } = request;
    await insertReview(tx, {
      submissionId: submission.id,
      reviewerId: reviewer.id,
      result,
      checklist,
      reasons,
      comment,
    });
    const closed = submission.outcome === "escalate" ? "closed_escalated" : "closed_reviewed";
    await moveCase(tx, current, result === "approved" ? closed : "in_progress", {
      actorId: reviewer.id,
      action: result === "approved" ? "case.approved" : "case.returned",
      details: { submissionId: submission.id, reasons, comment },
    });
  });
  return getCaseDetail(ctx, caseId);
}
