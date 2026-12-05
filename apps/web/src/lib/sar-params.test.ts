import { describe, expect, it } from "vitest";
import { DEFAULT_SARS, readSarState, sarSearch } from "./sar-params";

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
