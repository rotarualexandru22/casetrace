import type { RuleParamField } from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import {
  changedParams,
  describeRange,
  parseDecimal,
  splitList,
  toFormValues,
  toParams,
} from "./rule-form";

const fields: RuleParamField[] = [
  {
    key: "thresholdEur",
    title: "Reporting threshold",
    unit: "EUR",
    kind: "number",
    integer: false,
    minimum: 1000,
    maximum: 100000,
  },
  { key: "minDeposits", title: "Deposits needed", kind: "number", integer: true, minimum: 2 },
  { key: "channels", title: "Channels", kind: "choices", options: ["cash", "transfer", "p2p"] },
  { key: "keywords", title: "Keywords", kind: "list" },
  { key: "listsAsOf", title: "Lists as of", kind: "date" },
];

const params = {
  thresholdEur: 10000,
  minDeposits: 3,
  channels: ["cash"],
  keywords: ["btc", "usdt"],
  listsAsOf: "2026-10-30",
};

describe("rule form values", () => {
  it("round-trips stored params through the form", () => {
    const values = toFormValues(fields, params);
    expect(values).toEqual({
      thresholdEur: "10000",
      minDeposits: "3",
      channels: ["cash"],
      keywords: "btc, usdt",
      listsAsOf: "2026-10-30",
    });
    expect(toParams(fields, values)).toEqual({ params, errors: {} });
  });

  it("reports number fields that are empty or not numbers, and leaves ranges to the API", () => {
    const values = { ...toFormValues(fields, params), thresholdEur: "", minDeposits: "abc" };
    const { errors } = toParams(fields, values);
    expect(Object.keys(errors).sort()).toEqual(["minDeposits", "thresholdEur"]);
    expect(toParams(fields, { ...values, thresholdEur: "5", minDeposits: "1" }).errors).toEqual({});
  });

  it("reads plain decimals with thousands separators and refuses anything else", () => {
    expect(parseDecimal(" 10,000 ")).toBe(10000);
    expect(parseDecimal("0.9")).toBe(0.9);
    for (const text of ["0x10", "1e3", "", "12abc", "Infinity"]) {
      expect(parseDecimal(text)).toBeNull();
    }
  });

  it("splits lists on commas and lines and drops blanks", () => {
    expect(splitList(" btc,, usdt \n eth ,")).toEqual(["btc", "usdt", "eth"]);
  });
});

describe("rule form text", () => {
  it("states a number field's range", () => {
    expect(describeRange(fields[0]!)).toBe("From 1,000 EUR up to 100,000 EUR.");
    expect(describeRange(fields[1]!)).toBe("Whole number, from 2.");
    expect(describeRange(fields[2]!)).toBe("");
  });

  it("lists the parameters that changed between versions", () => {
    const after = { ...params, minDeposits: 2, channels: ["cash", "p2p"] };
    expect(changedParams(fields, params, after)).toEqual([
      { title: "Deposits needed", from: "3", to: "2" },
      { title: "Channels", from: "cash", to: "cash, p2p" },
    ]);
  });
});
