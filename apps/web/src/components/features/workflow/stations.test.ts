import { describe, expect, it } from "vitest";
import { alertStations, caseStations, sarStations } from "./stations";

const states = (list: ReturnType<typeof alertStations>) => list.map((station) => station.state);

describe("alertStations", () => {
  it("places an unreviewed alert at the first station", () => {
    expect(states(alertStations("open", null, null))).toEqual([
      "current",
      "next",
      "next",
      "next",
      "next",
    ]);
  });

  it("ends the line at the alert when it is cleared", () => {
    const stations = alertStations("closed_false_positive", null, null);
    expect(states(stations)).toEqual(["ended", "off", "off", "off", "off"]);
    expect(stations[0]?.note).toBe("Cleared: false positive");
  });

  it("stops at the SAR when an escalated alert has no case yet", () => {
    const stations = alertStations("escalated", 3, null);
    expect(states(stations)).toEqual(["done", "current", "next", "next", "next"]);
    expect(stations[1]?.note).toBe("SAR-0003");
  });

  it("reaches the case when the alert joined one", () => {
    const stations = alertStations("escalated", 3, 12);
    expect(states(stations)).toEqual(["done", "done", "current", "next", "next"]);
    expect(stations[2]?.note).toBe("CS-0012");
  });
});

const base = { alertCount: 2, returned: false, rfiStage: null, rfis: [] };

describe("alert assigned straight into a case", () => {
  it("skips the SAR station and names the case after the alert", () => {
    const stations = alertStations("escalated", null, 7, 30);
    expect(stations.map((station) => station.state)).toEqual([
      "done",
      "off",
      "current",
      "next",
      "next",
    ]);
    expect(stations[1]?.note).toBe("Skipped");
    expect(stations[2]?.note).toBe("AL-0030");
  });

  it("shows a case opened from an alert as having skipped the SAR", () => {
    const stations = caseStations({ ...base, status: "in_progress", originAlertId: 30 });
    expect(stations[1]).toEqual({ label: "SAR", state: "off", note: "From the alert" });
  });
});

describe("caseStations", () => {
  it("marks a referral without alerts and an investigation under way", () => {
    const stations = caseStations({ ...base, alertCount: 0, status: "in_progress" });
    expect(states(stations)).toEqual(["off", "done", "current", "next", "next"]);
    expect(stations[0]?.note).toBe("Referral");
    expect(stations.every((station) => station.note)).toBe(true);
  });

  it("puts a case waiting on a reply at the RFI station", () => {
    const stations = caseStations({
      ...base,
      status: "pending_rfi",
      rfiStage: "waiting",
      rfis: [{}],
    });
    expect(states(stations)).toEqual(["done", "done", "done", "current", "next"]);
    expect(stations[3]?.note).toBe("RFI waiting");
  });

  it("skips the RFI station when none was sent and the case reached QA", () => {
    expect(states(caseStations({ ...base, status: "pending_qa" }))).toEqual([
      "done",
      "done",
      "done",
      "off",
      "current",
    ]);
  });

  it("ends the line at QA once the case is closed", () => {
    const stations = caseStations({ ...base, status: "closed_reviewed", rfis: [{}] });
    expect(states(stations)).toEqual(["done", "done", "done", "done", "ended"]);
    expect(stations[4]?.note).toBe("Closed after review");
  });

  it("says when QA sent the case back", () => {
    const stations = caseStations({ ...base, status: "in_progress", returned: true });
    expect(stations[2]?.note).toBe("Returned by QA");
  });
});

describe("sarStations", () => {
  const sar = { source: "branch_staff", alertCount: 0, caseId: null } as const;

  it("names the referral source when no alert came first", () => {
    const stations = sarStations({ ...sar, status: "queued" });
    expect(states(stations)).toEqual(["off", "current", "next", "next", "next"]);
    expect(stations[0]?.note).toBe("Branch staff");
  });

  it("moves to the case once one is opened", () => {
    const stations = sarStations({ ...sar, alertCount: 2, status: "opened", caseId: 4 });
    expect(states(stations)).toEqual(["done", "done", "current", "next", "next"]);
    expect(stations[2]?.note).toBe("CS-0004");
  });

  it("ends the line at a discarded SAR", () => {
    expect(states(sarStations({ ...sar, status: "discarded" }))).toEqual([
      "off",
      "ended",
      "off",
      "off",
      "off",
    ]);
  });
});
