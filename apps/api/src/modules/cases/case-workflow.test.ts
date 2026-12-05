import { CASE_STATUSES, type CaseStatus } from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import { assertTransition, canTransition } from "./case-workflow.js";

// The whole state machine written out again, so any change to it has to be made twice on purpose.
const ALLOWED: [CaseStatus, CaseStatus][] = [
  ["open", "in_progress"],
  ["in_progress", "pending_rfi"],
  ["in_progress", "pending_qa"],
  ["pending_rfi", "in_progress"],
  ["pending_qa", "in_progress"],
  ["pending_qa", "closed_reviewed"],
  ["pending_qa", "closed_escalated"],
];

const pairs = CASE_STATUSES.flatMap((from) => CASE_STATUSES.map((to) => [from, to] as const));

describe("case state machine", () => {
  it.each(pairs)("%s to %s", (from, to) => {
    const allowed = ALLOWED.some(([a, b]) => a === from && b === to);
    expect(canTransition(from, to)).toBe(allowed);
    if (allowed) expect(() => assertTransition(from, to)).not.toThrow();
    else expect(() => assertTransition(from, to)).toThrow(/cannot move/);
  });
});
