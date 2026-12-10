import type { DryRunFigures } from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import { figureChange, figureText } from "./labels";

const base: DryRunFigures = {
  alerts: 12,
  newAlerts: 0,
  customersFlagged: 5,
  truePositives: 5,
  otherTypology: 0,
  falsePositives: 0,
  labelled: 5,
  precision: 1,
  recall: 1,
};

describe("dry run figures", () => {
  it("shows counts as signed changes and rates as percentage points", () => {
    const proposed = {
      ...base,
      alerts: 20,
      falsePositives: 2,
      customersFlagged: 7,
      precision: 5 / 7,
    };
    expect(figureChange(base, proposed, "alerts")).toBe("+8");
    expect(figureChange(base, proposed, "precision")).toBe("-28.6 pts");
    expect(figureChange(base, proposed, "recall")).toBe("");
  });

  it("shows a dash for a rate that is not defined", () => {
    const empty = { ...base, customersFlagged: 0, precision: null };
    expect(figureText(empty, "precision")).toBe("—");
    expect(figureChange(base, empty, "precision")).toBe("");
    expect(figureText(base, "recall")).toBe("100%");
  });
});
