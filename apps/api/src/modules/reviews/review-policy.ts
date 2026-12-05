import type { CaseStatus, SessionUser } from "@casetrace/shared";

interface Reviewed {
  status: CaseStatus;
  ownerId: number;
  sarAuthorIds: (number | null)[];
}

// Why this user cannot decide on the case, or null when they can. Four eyes: never your own work.
export function reviewBlock(user: SessionUser, item: Reviewed): string | null {
  if (user.role !== "qa") return "Only a QA reviewer decides on submissions.";
  if (item.status !== "pending_qa") return "No submission is waiting for review.";
  if (item.ownerId === user.id || item.sarAuthorIds.includes(user.id)) {
    return "You owned or reported this case, so another reviewer must decide.";
  }
  return null;
}
