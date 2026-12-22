import { describe, expect, it } from "vitest";
import { DEFAULT_SARS, readSarState, sarSearch, statusPatch } from "./sar-params";

describe("SAR list address", () => {
  it("shows the queue by default and writes nothing for it", () => {
    expect(readSarState(new URLSearchParams())).toEqual(DEFAULT_SARS);
    expect(sarSearch(DEFAULT_SARS)).toBe("");
  });

  it("keeps a filtered view through a round trip", () => {
    const search = "view=all&source=branch_staff&page=2&pageSize=50";
    expect(sarSearch(readSarState(new URLSearchParams(search)))).toBe(search);
  });

  it("ignores values it does not know", () => {
    const state = readSarState(new URLSearchParams("view=trash&source=rumour&page=-1"));
    expect(state).toEqual(DEFAULT_SARS);
  });
});

describe("SAR state filter", () => {
  it("round-trips a state and drops one it does not know", () => {
    const read = (search: string) => readSarState(new URLSearchParams(search));
    expect(read("view=mine&status=draft")).toMatchObject({ view: "mine", status: "draft" });
    expect(sarSearch(read("view=mine&status=draft"))).toBe("view=mine&status=draft");
    expect(read("status=lost").status).toBeUndefined();
  });

  it("shows drafts in the author's own view, since the queue and all-filed views never hold them", () => {
    expect(statusPatch(DEFAULT_SARS, "draft")).toEqual({ status: "draft", view: "mine" });
    expect(statusPatch({ ...DEFAULT_SARS, view: "todo" }, "draft")).toEqual({ status: "draft" });
    expect(statusPatch(DEFAULT_SARS, "queued")).toEqual({ status: "queued" });
  });
});
