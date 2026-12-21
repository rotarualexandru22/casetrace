import type { SarSection } from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import { isStepDone, SAR_STEPS, SECTION_ORDER, stepErrors, stepOfSection } from "./labels";

const empty: Record<SarSection, string> = {
  summary: "",
  who: "",
  locations: "",
  reason: "",
  activity: "",
  timing: "",
  method: "",
};

describe("guided SAR steps", () => {
  it("asks for every section exactly once", () => {
    const asked = SAR_STEPS.flatMap((step) => [...step.sections]);
    expect([...asked].sort()).toEqual([...SECTION_ORDER].sort());
  });

  it("sends a missing section back to the step that asks for it", () => {
    expect(stepOfSection("locations")).toBe("Customer");
    expect(stepOfSection("summary")).toBe("What happened");
    expect(stepOfSection("reason")).toBe("Why and evidence");
  });

  it("counts a step done when its required sections have text, ignoring optional ones", () => {
    expect(isStepDone("What happened", empty)).toBe(false);
    expect(isStepDone("What happened", { ...empty, summary: "Cash in, wires out." })).toBe(true);
    expect(isStepDone("What happened", { ...empty, summary: "Too short" })).toBe(false);
    expect(isStepDone("Customer", { ...empty, who: "A", locations: "  " })).toBe(false);
    expect(isStepDone("Review and file", { ...empty, summary: "x" })).toBe(false);
  });

  it("names only the current step's problems, with the filing rule's message", () => {
    expect(stepErrors("What happened", empty)).toEqual({
      summary: "Write at least 10 characters.",
    });
    expect(stepErrors("Customer", { ...empty, who: "Ana Example, NL" })).toEqual({
      locations: "Write at least 10 characters.",
    });
    expect(
      stepErrors("Why and evidence", { ...empty, reason: "No visible business purpose." }),
    ).toEqual({});
  });
});
