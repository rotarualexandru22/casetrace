import { base, Faker } from "@faker-js/faker";
import { FALLBACK_LOCALE, HOME_COUNTRIES } from "./reference-data.js";
import type { CustomerType, Dataset, Typology } from "./types.js";

// Its own seed, so link data never changes the customers, transactions or alerts of the dataset.
export const LINK_SEED = 4242;

const MULE_TYPOLOGIES: readonly Typology[] = ["funnel", "p2p_crypto"];
const HOUSEHOLDS = 10;
const ACCOUNTANT_OFFICES = 2;
const ACCOUNTANT_CLIENTS = 3;
const AGENT_CLIENTS = 2;
const SEPARATE_OWNER_SHARE = 0.5;

export type RelatedPartyRole = "director" | "owner";

export interface AddressSeed {
  line: string;
  postalCode: string;
  city: string;
}

export interface RelatedPartySeed {
  name: string;
  birthDate: string;
  country: string;
}

// Rows point at customers and parties by array index, like the main dataset.
export interface RoleSeed {
  customerIndex: number;
  partyIndex: number;
  role: RelatedPartyRole;
}

export interface LinkData {
  // One address per customer, in customer order.
  addresses: AddressSeed[];
  parties: RelatedPartySeed[];
  roles: RoleSeed[];
}

// Builds addresses and directors for the dataset's customers and plants shared ones:
// shell companies behind one nominee director at formation agents' addresses, money mules
// sharing flats, and benign look-alikes (households, an accountant's office, a serial founder).
export function generateLinkData(dataset: Dataset, seed = LINK_SEED): LinkData {
  const rng = new Faker({ locale: [FALLBACK_LOCALE, base] });
  rng.seed(seed);
  const locals = new Map(
    HOME_COUNTRIES.map(({ code, locale }, i) => {
      const local = new Faker({ locale: [locale, FALLBACK_LOCALE, base] });
      local.seed(seed + i + 1);
      return [code, local] as const;
    }),
  );
  const fakerFor = (country: string) => locals.get(country) ?? rng;
  const newAddress = (country: string): AddressSeed => {
    const local = fakerFor(country);
    return {
      line: local.location.streetAddress(),
      postalCode: local.location.zipCode(),
      city: local.location.city(),
    };
  };

  const customers = dataset.customers.map((customer, index) => ({ ...customer, index }));
  const labels = new Map(dataset.labels.map((label) => [label.customerIndex, label.typology]));
  const addresses = customers.map((customer) => newAddress(customer.country));

  // Customers already given a shared address, so no one is planted twice.
  const sharing = new Set<number>();
  const share = (indexes: number[]) => {
    const first = indexes[0];
    if (first === undefined || indexes.length < 2) return;
    const address = newAddress(customers[first]!.country);
    for (const index of indexes) {
      addresses[index] = address;
      sharing.add(index);
    }
  };
  const ordinary = (type: CustomerType, country?: string) =>
    customers
      .filter((c) => c.type === type && !labels.has(c.index) && !sharing.has(c.index))
      .filter((c) => country === undefined || c.country === country)
      .map((c) => c.index);
  const pick = (indexes: number[], count: number) => rng.helpers.shuffle(indexes).slice(0, count);

  // Shell companies: each at a local formation agent's address, shared with ordinary clients.
  const shells = customers.filter((c) => labels.get(c.index) === "shell_company");
  for (const shell of shells) {
    share([shell.index, ...pick(ordinary("business", shell.country), AGENT_CLIENTS)]);
  }

  // Money mules recruited in the same country share a flat.
  const mules = customers.filter((c) => {
    const typology = labels.get(c.index);
    return typology !== undefined && MULE_TYPOLOGIES.includes(typology);
  });
  for (const country of [...new Set(mules.map((m) => m.country))].sort()) {
    share(mules.filter((m) => m.country === country).map((m) => m.index));
  }

  // Households: two ordinary individuals of the same country at one home, one country at a time.
  const residents = new Map(
    HOME_COUNTRIES.map(({ code }) => [code, rng.helpers.shuffle(ordinary("individual", code))]),
  );
  for (let households = 0, added = true; households < HOUSEHOLDS && added;) {
    added = false;
    for (const people of residents.values()) {
      if (households >= HOUSEHOLDS || people.length < 2) continue;
      share(people.splice(0, 2));
      households++;
      added = true;
    }
  }

  // An accountant's office: several ordinary businesses registered at the same address.
  const officeCountries = HOME_COUNTRIES.map((c) => c.code)
    .map((code) => ({ code, count: ordinary("business", code).length }))
    .filter((c) => c.count >= ACCOUNTANT_CLIENTS)
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
    .slice(0, ACCOUNTANT_OFFICES);
  for (const { code } of officeCountries) {
    share(pick(ordinary("business", code), ACCOUNTANT_CLIENTS));
  }

  const parties: RelatedPartySeed[] = [];
  const roles: RoleSeed[] = [];
  const known = new Set<string>();
  const newPerson = (country: string): number => {
    for (;;) {
      const name = fakerFor(country).person.fullName();
      const birthDate = rng.date
        .between({ from: "1950-01-01T00:00:00Z", to: "1998-12-31T00:00:00Z" })
        .toISOString()
        .slice(0, 10);
      const key = `${name}|${birthDate}`;
      if (!known.has(key)) {
        known.add(key);
        return parties.push({ name, birthDate, country }) - 1;
      }
    }
  };

  // One nominee director for every shell company, and no owner on record.
  const shellIndexes = new Set(shells.map((s) => s.index));
  const nominee = shells.length ? newPerson(rng.helpers.arrayElement(shells).country) : -1;
  // A serial founder who directs two ordinary businesses: a benign director link.
  const founded = pick(
    customers.filter((c) => c.type === "business" && !labels.has(c.index)).map((c) => c.index),
    2,
  );
  const founder = founded.length === 2 ? newPerson(customers[founded[0]!]!.country) : -1;

  for (const business of customers.filter((c) => c.type === "business")) {
    if (shellIndexes.has(business.index)) {
      roles.push({ customerIndex: business.index, partyIndex: nominee, role: "director" });
      continue;
    }
    const director =
      founded.length === 2 && founded.includes(business.index)
        ? founder
        : newPerson(business.country);
    roles.push({ customerIndex: business.index, partyIndex: director, role: "director" });
    const owner =
      rng.number.float() < SEPARATE_OWNER_SHARE ? newPerson(business.country) : director;
    roles.push({ customerIndex: business.index, partyIndex: owner, role: "owner" });
  }

  return { addresses, parties, roles };
}
