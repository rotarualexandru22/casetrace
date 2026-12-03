import { describe, expect, it } from "vitest";
import { caseSearch, DEFAULT_CASES, readCaseState } from "./case-params";

const read = (search: string) => readCaseState(new URLSearchParams(search));

describe("case list address", () => {
  it("falls back to the default view for anything invalid", () => {
    expect(read("status=done&priority=urgent&assignee=you&breached=1&page=0&pageSize=7")).toEqual(
      DEFAULT_CASES,
    );
  });

  it("round-trips a filtered view and omits defaults", () => {
    const search = "status=pending_rfi&priority=high&assignee=me&breached=true&page=2";
    expect(caseSearch(read(search))).toBe(search);
    expect(caseSearch(DEFAULT_CASES)).toBe("");
  });
});
