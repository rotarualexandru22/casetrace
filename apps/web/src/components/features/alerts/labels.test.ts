import { describe, expect, it } from "vitest";
import { splitAmounts } from "./labels";

describe("splitAmounts", () => {
  it("separates euro amounts from the text around them", () => {
    expect(splitAmounts("Turnover was €81,788.00, 12.03 times €6,800.00.")).toEqual([
      { text: "Turnover was ", amount: false },
      { text: "€81,788.00", amount: true },
      { text: ", 12.03 times ", amount: false },
      { text: "€6,800.00", amount: true },
      { text: ".", amount: false },
    ]);
  });

  it("leaves a finding without amounts whole", () => {
    expect(splitAmounts("26 different senders")).toEqual([
      { text: "26 different senders", amount: false },
    ]);
  });
});
