import type { CaseDetail, Investigation } from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import { caseSteps } from "./case-steps";

const item = (patch: Partial<CaseDetail> = {}) =>
  ({
    status: "in_progress",
    openedAt: "2026-12-05T10:00:00.000Z",
    rfis: [],
    ...patch,
  }) as CaseDetail;

const inv = (patch: Partial<Investigation> = {}) =>
  ({
    sarSummary: "",
    periodFrom: null,
    periodTo: null,
    analysis: "",
    outcome: null,
    rationale: "",
    redFlags: [],
    ...patch,
  }) as unknown as Investigation;

const states = (steps: ReturnType<typeof caseSteps>) => steps.map((step) => step.state);

describe("case path", () => {
  it("points a new case at Start and keeps the RFI optional", () => {
    expect(states(caseSteps(item({ status: "open" }), undefined))).toEqual([
      "current",
      "upcoming",
      "upcoming",
      "optional",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
  });

  it("moves to the first unfinished step and summarises the finished ones", () => {
    const steps = caseSteps(
      item(),
      inv({ sarSummary: "Cash in, wires out.", periodFrom: "2026-09-01", periodTo: "2026-09-30" }),
    );
    expect(states(steps).slice(0, 3)).toEqual(["done", "done", "current"]);
    expect(steps[1]?.summary).toBe("01 Sep 2026 to 30 Sep 2026");
    expect(steps[3]?.summary).toBe("Not needed so far");
  });

  it("never lets the optional RFI become the next step", () => {
    const steps = caseSteps(
      item(),
      inv({
        sarSummary: "Cash in, wires out.",
        periodFrom: "2026-09-01",
        periodTo: "2026-09-30",
        redFlags: [
          {
            code: "rapid_pass_through",
            origin: "suggested",
            evidence: null,
            decision: "confirmed",
          },
        ],
      }),
    );
    expect(steps.find((step) => step.state === "current")?.key).toBe("analysis");
    expect(steps[2]?.summary).toBe("1 confirmed, 0 dismissed");
  });

  it("marks every required step done once the case is with QA", () => {
    const steps = caseSteps(item({ status: "pending_qa" }), undefined);
    expect(states(steps)).toEqual(["done", "done", "done", "optional", "done", "done", "done"]);
    expect(steps.at(-1)).toMatchObject({ key: "qa", state: "done", summary: "With QA" });
  });

  it("settles Red flags without any flag once the analysis is written", () => {
    const steps = caseSteps(
      item(),
      inv({
        sarSummary: "Cash in, wires out.",
        periodFrom: "2026-09-01",
        periodTo: "2026-09-30",
        analysis: "Salary and rent only.",
        outcome: "close_after_review",
        rationale: "Activity matches the profile.",
      }),
    );
    expect(steps[2]).toMatchObject({ key: "red_flags", state: "done", summary: "None kept" });
    expect(steps.find((step) => step.state === "current")?.key).toBe("qa");
  });
});
