import { fakerFor, uniqueIban, type GeneratorContext } from "./context.js";
import {
  CRYPTO_EXCHANGES,
  FOREIGN_COUNTRIES,
  HIGH_RISK_COUNTRIES,
  HOME_COUNTRIES,
  IBAN_COUNTRIES,
  UTILITY_SUFFIXES,
} from "./reference-data.js";
import type { CounterpartyType } from "./types.js";

// Counterparty indexes grouped by the role they play in generated activity.
export interface CounterpartyPool {
  employers: number[];
  landlords: number[];
  utilities: number[];
  taxOffices: Map<string, number>;
  merchants: number[];
  individuals: number[];
  businessPartners: number[];
  foreignBusinesses: number[];
  highRisk: number[];
  exchanges: number[];
}

// Adds one counterparty and returns its index.
function addCounterparty(
  ctx: GeneratorContext,
  name: string,
  country: string,
  type: CounterpartyType,
): number {
  const hasIban = IBAN_COUNTRIES.has(country);
  ctx.dataset.counterparties.push({
    name,
    country,
    type,
    iban: hasIban ? uniqueIban(ctx, country) : null,
    accountRef: hasIban ? null : `${country}-${ctx.rng.string.numeric(12)}`,
  });
  return ctx.dataset.counterparties.length - 1;
}

// Picks a eurozone country, weighted like the customer base.
function homeCountry(ctx: GeneratorContext): string {
  return ctx.rng.helpers.weightedArrayElement(
    HOME_COUNTRIES.map((c) => ({ weight: c.weight, value: c.code })),
  );
}

// Calls make() count times and collects the results.
function times<T>(count: number, make: () => T): T[] {
  return Array.from({ length: count }, make);
}

// Builds every counterparty used by normal activity and by the injected scenarios.
export function buildCounterpartyPool(ctx: GeneratorContext): CounterpartyPool {
  const company = (country: string) => fakerFor(ctx, country).company.name();
  const person = (country: string) => {
    const f = fakerFor(ctx, country);
    return `${f.person.firstName()} ${f.person.lastName()}`;
  };
  const localBusiness = (type: CounterpartyType = "business") => {
    const country = homeCountry(ctx);
    return addCounterparty(ctx, company(country), country, type);
  };

  const taxOffices = new Map<string, number>();
  for (const { code } of HOME_COUNTRIES) {
    taxOffices.set(
      code,
      addCounterparty(ctx, `National Tax Office ${code}`, code, "tax_authority"),
    );
  }

  return {
    employers: times(40, () => localBusiness()),
    landlords: times(30, () => localBusiness()),
    utilities: times(12, () => {
      const country = homeCountry(ctx);
      const city = fakerFor(ctx, country).location.city();
      const name = `${city} ${ctx.rng.helpers.arrayElement(UTILITY_SUFFIXES)}`;
      return addCounterparty(ctx, name, country, "utility_provider");
    }),
    taxOffices,
    merchants: times(60, () => localBusiness()),
    individuals: times(320, () => {
      const country = homeCountry(ctx);
      return addCounterparty(ctx, person(country), country, "individual");
    }),
    businessPartners: times(120, () => localBusiness()),
    foreignBusinesses: times(30, () => {
      const country = ctx.rng.helpers.arrayElement(FOREIGN_COUNTRIES);
      return addCounterparty(ctx, ctx.rng.company.name(), country, "business");
    }),
    highRisk: times(9, () => {
      const country = ctx.rng.helpers.arrayElement(HIGH_RISK_COUNTRIES);
      return addCounterparty(ctx, ctx.rng.company.name(), country, "business");
    }),
    exchanges: CRYPTO_EXCHANGES.map((e) =>
      addCounterparty(ctx, e.name, e.country, "crypto_exchange"),
    ),
  };
}
