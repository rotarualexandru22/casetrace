import { describe, expect, it } from "vitest";
import { isDirty, isStale, reconcile } from "./step-state";

const old = { text: "old" };
const typed = { base: old, values: { text: "mine" }, sent: null };

describe("investigation step state", () => {
  it("follows the saved copy until something is typed", () => {
    const next = reconcile({ base: old, values: old, sent: null }, { text: "theirs" });
    expect(next.values).toEqual({ text: "theirs" });
  });

  it("keeps typed text and marks it stale when someone else saves", () => {
    const saved = { text: "theirs" };
    const next = reconcile(typed, saved);
    expect(next.values).toEqual({ text: "mine" });
    expect(isStale(next, saved)).toBe(true);
  });

  it("is only unsaved, not stale, when typing continued during its own save", () => {
    const saved = { text: "mine" };
    const next = reconcile({ base: old, values: { text: "mine and more" }, sent: saved }, saved);
    expect(isStale(next, saved)).toBe(false);
    expect(isDirty(next, saved)).toBe(true);
  });

  it("stays current when only another step changed", () => {
    expect(isStale(reconcile(typed, old), old)).toBe(false);
  });
});
