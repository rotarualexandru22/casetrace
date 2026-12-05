import {
  qaReviewSchema,
  submissionSnapshotSchema,
  type CaseSubmissions,
  type Paginated,
  type ReviewQueueItem,
  type ReviewQueueQuery,
  type SessionUser,
} from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { toPage } from "../../utils/pagination.js";
import { findCase } from "../cases/case-repository.js";
import { reviewBlock } from "./review-policy.js";
import { listSarAuthorIds, listSubmissions, listWaiting } from "./review-repository.js";

type Row = Awaited<ReturnType<typeof listSubmissions>>[number];

function toReview(row: Row) {
  if (!row.result) return null;
  return qaReviewSchema.parse({ ...row, reviewedAt: row.reviewedAt?.toISOString() });
}

// Every stored version of the case's submissions, and whether this user may decide on the newest.
export async function getCaseSubmissions(
  ctx: AppContext,
  caseId: number,
  user: SessionUser,
): Promise<CaseSubmissions> {
  const current = await findCase(ctx.db, caseId);
  if (!current) throw HttpError.notFound("Case not found.");
  const [rows, sarAuthorIds] = await Promise.all([
    listSubmissions(ctx.db, caseId),
    listSarAuthorIds(ctx.db, caseId),
  ]);
  return {
    submissions: rows.map((row) => ({
      id: row.id,
      version: row.version,
      submittedByName: row.submittedByName,
      submittedAt: row.submittedAt.toISOString(),
      snapshot: submissionSnapshotSchema.parse(row.snapshot),
      review: toReview(row),
    })),
    reviewBlock: reviewBlock(user, {
      status: current.status,
      ownerId: current.assigneeId,
      sarAuthorIds,
    }),
  };
}

export async function getReviewQueue(
  ctx: AppContext,
  query: ReviewQueueQuery,
): Promise<Paginated<ReviewQueueItem>> {
  const now = Date.now();
  const { rows, total } = await listWaiting(ctx.db, query);
  const data = rows.map((row) => ({
    ...row,
    submittedAt: row.submittedAt.toISOString(),
    slaDueAt: row.slaDueAt.toISOString(),
    slaBreached: row.slaDueAt.getTime() < now,
  }));
  return toPage(data, total, query);
}
