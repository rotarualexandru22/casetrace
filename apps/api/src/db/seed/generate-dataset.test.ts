import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { typology } from "../schema.js";
import { DEFAULT_END, DEFAULT_START, generateDataset } from "./generate-dataset.js";
import type { Dataset } from "./types.js";

describe("generateDataset", () => {
  let dataset: Dataset;

  beforeAll(() => {
    dataset = generateDataset({ seed: 42 });
  });

  it("is repeatable: the same seed gives exactly the same data", () => {
    expect(generateDataset({ seed: 42 })).toEqual(dataset);
  });

  // Guards against silent changes, e.g. from a Faker upgrade; update only on purpose.
  it("matches the recorded fingerprint for seed 42", () => {
    const fingerprint = createHash("sha256").update(JSON.stringify(dataset)).digest("hex");
    expect(fingerprint).toBe("3886f6af12bb5cf0ce187d9085aaef71dc9cec016b17409ca3b65befa58b37e6");
  });

  it("changes when the seed changes", () => {
    const other = generateDataset({ seed: 7 });
    expect(other.customers.map((c) => c.name)).not.toEqual(dataset.customers.map((c) => c.name));
  });

  it("creates 200 customers, each with one account", () => {
    expect(dataset.customers).toHaveLength(200);
    expect(dataset.customers.filter((c) => c.type === "individual")).toHaveLength(150);
    expect(dataset.accounts).toHaveLength(200);
    expect(new Set(dataset.accounts.map((a) => a.customerIndex)).size).toBe(200);
  });

  it("produces about a year of activity", () => {
    expect(dataset.transactions.length).toBeGreaterThan(45_000);
    expect(dataset.transactions.length).toBeLessThan(80_000);
  });

  it("labels five distinct customers for every typology", () => {
    for (const t of typology.enumValues) {
      expect(
        dataset.labels.filter((l) => l.typology === t),
        t,
      ).toHaveLength(5);
    }
    expect(new Set(dataset.labels.map((l) => l.customerIndex)).size).toBe(35);
  });

  it("keeps every amount positive with exactly two decimals", () => {
    for (const t of dataset.transactions) {
      expect(t.amount).toMatch(/^\d+\.\d{2}$/);
      expect(t.amount).not.toBe("0.00");
    }
  });

  it("books every transaction inside the window and after its account opened", () => {
    for (const t of dataset.transactions) {
      const account = dataset.accounts[t.accountIndex];
      expect(account).toBeDefined();
      expect(t.bookedAt >= DEFAULT_START && t.bookedAt < DEFAULT_END).toBe(true);
      expect(t.bookedAt >= (account?.openedAt ?? DEFAULT_START)).toBe(true);
    }
  });

  it("only leaves the counterparty empty for cash", () => {
    for (const t of dataset.transactions) {
      if (t.counterpartyIndex === null) {
        expect(t.channel).toBe("cash");
      } else {
        expect(dataset.counterparties[t.counterpartyIndex]).toBeDefined();
      }
    }
  });

  it("uses unique IBANs and gives every counterparty an IBAN or account reference", () => {
    const ibans = [
      ...dataset.accounts.map((a) => a.iban),
      ...dataset.counterparties.flatMap((c) => (c.iban ? [c.iban] : [])),
    ];
    expect(new Set(ibans).size).toBe(ibans.length);
    for (const c of dataset.counterparties) {
      expect(c.iban !== null || c.accountRef !== null).toBe(true);
    }
  });

  it("orders transactions by booking time", () => {
    const times = dataset.transactions.map((t) => t.bookedAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("gives shell companies no payroll, rent, utilities or taxes", () => {
    const shellAccounts = new Set(
      dataset.labels.filter((l) => l.typology === "shell_company").map((l) => l.customerIndex),
    );
    const operatingCosts = dataset.transactions.filter(
      (t) =>
        shellAccounts.has(dataset.accounts[t.accountIndex]?.customerIndex ?? -1) &&
        t.direction === "out" &&
        /Salary|rent|Electricity|Internet|Water|Telecom|VAT/.test(t.reference),
    );
    expect(operatingCosts).toHaveLength(0);
  });
});
