import type { ReviewQueueQuery } from "@casetrace/shared";
import { and, asc, count, desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import { cases, caseSubmissions, customers, qaReviews, sars, users } from "../../db/schema.js";
import { alias } from "drizzle-orm/pg-core";
import { offsetFor } from "../../utils/pagination.js";

const reviewers = alias(users, "reviewers");

// The case's submissions, newest first, each with its review if it has one.
export function listSubmissions(db: DbOrTx, caseId: number) {
  return db
    .select({
      id: caseSubmissions.id,
      version: caseSubmissions.version,
      submittedByName: users.name,
      submittedAt: caseSubmissions.submittedAt,
      snapshot: caseSubmissions.snapshot,
      reviewerName: reviewers.name,
      result: qaReviews.result,
      checklist: qaReviews.checklist,
      reasons: qaReviews.reasons,
      comment: qaReviews.comment,
      reviewedAt: qaReviews.reviewedAt,
    })
    .from(caseSubmissions)
    .innerJoin(users, eq(users.id, caseSubmissions.submittedById))
    .leftJoin(qaReviews, eq(qaReviews.submissionId, caseSubmissions.id))
    .leftJoin(reviewers, eq(reviewers.id, qaReviews.reviewerId))
    .where(eq(caseSubmissions.caseId, caseId))
    .orderBy(desc(caseSubmissions.version));
}

export async function findLatestSubmission(db: DbOrTx, caseId: number) {
  const [row] = await db
    .select({
      id: caseSubmissions.id,
      version: caseSubmissions.version,
      outcome: caseSubmissions.outcome,
    })
    .from(caseSubmissions)
    .where(eq(caseSubmissions.caseId, caseId))
    .orderBy(desc(caseSubmissions.version))
    .limit(1);
  return row;
}

export async function insertSubmission(db: DbOrTx, values: typeof caseSubmissions.$inferInsert) {
  const [row] = await db
    .insert(caseSubmissions)
    .values(values)
    .returning({ id: caseSubmissions.id });
  if (!row) throw new Error("Submission was not stored");
  return row.id;
}

export async function insertReview(db: DbOrTx, values: typeof qaReviews.$inferInsert) {
  await db.insert(qaReviews).values(values);
}

// Everyone who wrote a SAR the case investigates.
export async function listSarAuthorIds(db: DbOrTx, caseId: number) {
  const rows = await db
    .select({ authorId: sars.authorId })
    .from(sars)
    .where(and(eq(sars.caseId, caseId), isNotNull(sars.authorId)));
  return rows.map((row) => row.authorId);
}

const isWaiting = and(eq(cases.status, "pending_qa"), isNull(qaReviews.id));

// Unreviewed submissions of cases waiting for QA; the longest waiting comes first.
export async function listWaiting(db: DbOrTx, query: ReviewQueueQuery) {
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        caseId: cases.id,
        originAlertId: cases.originAlertId,
        customerName: customers.name,
        priority: cases.priority,
        status: cases.status,
        ownerName: users.name,
        version: caseSubmissions.version,
        outcome: caseSubmissions.outcome,
        submittedAt: caseSubmissions.submittedAt,
        slaDueAt: cases.slaDueAt,
      })
      .from(caseSubmissions)
      .innerJoin(cases, eq(cases.id, caseSubmissions.caseId))
      .innerJoin(customers, eq(customers.id, cases.customerId))
      .innerJoin(users, eq(users.id, cases.assigneeId))
      .leftJoin(qaReviews, eq(qaReviews.submissionId, caseSubmissions.id))
      .where(isWaiting)
      .orderBy(asc(caseSubmissions.submittedAt), asc(caseSubmissions.id))
      .limit(query.pageSize)
      .offset(offsetFor(query)),
    db
      .select({ total: count() })
      .from(caseSubmissions)
      .innerJoin(cases, eq(cases.id, caseSubmissions.caseId))
      .leftJoin(qaReviews, eq(qaReviews.submissionId, caseSubmissions.id))
      .where(isWaiting),
  ]);
  return { rows, total: totals?.total ?? 0 };
}
