import { describe, expect, it } from "vitest";
import { generateDataset } from "./generate-dataset.js";
import { generateLinkData, type LinkData } from "./link-data.js";
import type { Dataset } from "./types.js";

const dataset = generateDataset();
const links = generateLinkData(dataset);

const labelOf = (data: Dataset, index: number) =>
  data.labels.find((label) => label.customerIndex === index)?.typology;

// Customer indexes grouped by full address within one country; only groups of two or more.
function sharedAddresses(data: Dataset, link: LinkData): number[][] {
  const groups = new Map<string, number[]>();
  link.addresses.forEach((a, i) => {
    const key = `${data.customers[i]!.country}|${a.line}|${a.postalCode}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });
  return [...groups.values()].filter((group) => group.length > 1);
}

function directorsOf(link: LinkData, customerIndex: number) {
  return link.roles
    .filter((r) => r.customerIndex === customerIndex && r.role === "director")
    .map((r) => r.partyIndex);
}

describe("generateLinkData", () => {
  it("is repeatable and leaves the dataset untouched", () => {
    const copy = structuredClone(dataset);
    expect(generateLinkData(copy)).toEqual(links);
    expect(copy).toEqual(dataset);
    expect(generateLinkData(dataset, 7)).not.toEqual(links);
  });

  it("gives every customer an address and every business one director", () => {
    expect(links.addresses).toHaveLength(dataset.customers.length);
    for (const address of links.addresses) {
      expect(address.line && address.postalCode && address.city).toBeTruthy();
    }
    dataset.customers.forEach((customer, i) => {
      expect(directorsOf(links, i)).toHaveLength(customer.type === "business" ? 1 : 0);
    });
    const people = links.parties.map((p) => `${p.name}|${p.birthDate}`);
    expect(new Set(people).size).toBe(people.length);
  });

  it("puts every shell company behind one nominee director with no owner on record", () => {
    const shells = dataset.customers.flatMap((_, i) =>
      labelOf(dataset, i) === "shell_company" ? [i] : [],
    );
    expect(shells.length).toBeGreaterThan(1);
    const nominees = new Set(shells.flatMap((i) => directorsOf(links, i)));
    expect(nominees.size).toBe(1);
    const owners = links.roles.filter(
      (r) => shells.includes(r.customerIndex) && r.role === "owner",
    );
    expect(owners).toEqual([]);
  });

  it("shares formation agents' and mules' addresses, and plants benign look-alikes", () => {
    const groups = sharedAddresses(dataset, links);
    const labelsIn = (group: number[]) => group.map((i) => labelOf(dataset, i));

    // Shells sit with ordinary companies of their own country wherever one exists.
    const agentGroups = groups.filter((g) => labelsIn(g).includes("shell_company"));
    expect(agentGroups.length).toBeGreaterThanOrEqual(3);
    for (const group of agentGroups) {
      expect(labelsIn(group).filter((l) => l === undefined).length).toBeGreaterThan(0);
    }

    const muleGroups = groups.filter((g) =>
      labelsIn(g).every((l) => l === "funnel" || l === "p2p_crypto"),
    );
    expect(muleGroups.length).toBeGreaterThan(0);

    // Unlabelled customers sharing an address: households and accountants' offices.
    const benign = groups.filter((g) => labelsIn(g).every((l) => l === undefined));
    const countries = new Set(benign.map((g) => dataset.customers[g[0]!]!.country));
    expect(benign.length).toBeGreaterThanOrEqual(10);
    expect(countries.size).toBeGreaterThan(3);
    for (const group of groups) {
      expect(new Set(group.map((i) => dataset.customers[i]!.country)).size).toBe(1);
    }
  });
});
