import { addDays, fakerFor, uniqueIban, type GeneratorContext } from "./context.js";
import type { CounterpartyPool } from "./counterparty-pool.js";
import { centsToDecimal, eurosToCents } from "./money.js";
import { BUSINESS_ACTIVITIES, HOME_COUNTRIES, INDIVIDUAL_ACTIVITIES } from "./reference-data.js";
import type { CustomerType, RiskRating } from "./types.js";

// Everything the activity generators need to know about one customer.
export interface CustomerProfile {
  customerIndex: number;
  accountIndex: number;
  type: CustomerType;
  country: string;
  activity: string;
  // Net salary for individuals, monthly revenue for businesses.
  monthlyIncomeCents: number;
  expectedVolumeCents: number;
  employer: number;
  landlord: number;
  utility: number;
  rentCents: number;
  employees: number[];
}

// Rounds cents to whole hundreds of euros, the way customers declare volumes.
function roundToHundredEuros(cents: number): number {
  return Math.round(cents / 10_000) * 10_000;
}

// Creates customers with one EUR account each and returns their profiles.
export function createCustomers(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  counts: { individuals: number; businesses: number },
): CustomerProfile[] {
  const { rng } = ctx;
  const profiles: CustomerProfile[] = [];
  const types: CustomerType[] = [
    ...Array<CustomerType>(counts.individuals).fill("individual"),
    ...Array<CustomerType>(counts.businesses).fill("business"),
  ];

  for (const type of types) {
    const country = rng.helpers.weightedArrayElement(
      HOME_COUNTRIES.map((c) => ({ weight: c.weight, value: c.code })),
    );
    const local = fakerFor(ctx, country);
    const isIndividual = type === "individual";

    // Most customers predate the window; about one in ten joins during it.
    const joinsDuringWindow = rng.number.float() < 0.1;
    const onboardedAt = joinsDuringWindow
      ? addDays(ctx.start, rng.number.int({ min: 0, max: 270 }))
      : addDays(ctx.start, -rng.number.int({ min: 30, max: 3650 }));

    const monthlyIncomeCents = isIndividual
      ? eurosToCents(rng.number.int({ min: 1800, max: 6500 }))
      : eurosToCents(rng.number.int({ min: 20_000, max: 250_000 }));
    // Turnover is roughly income in plus spending out, declared with some headroom.
    const expectedVolumeCents = roundToHundredEuros(
      monthlyIncomeCents * 2 * rng.number.float({ min: 1.05, max: 1.35 }),
    );
    const rentCents = isIndividual
      ? roundToHundredEuros(monthlyIncomeCents * rng.number.float({ min: 0.25, max: 0.4 }))
      : eurosToCents(rng.number.int({ min: 1500, max: 9000 }));

    const riskRating = rng.helpers.weightedArrayElement<RiskRating>([
      { weight: 70, value: "low" },
      { weight: 25, value: "medium" },
      { weight: 5, value: "high" },
    ]);

    const activity = rng.helpers.arrayElement(
      isIndividual ? INDIVIDUAL_ACTIVITIES : BUSINESS_ACTIVITIES,
    );
    // Payroll grows with revenue: roughly one employee per 20,000 EUR of monthly revenue.
    const employeeCount = Math.min(12, Math.max(1, Math.round(monthlyIncomeCents / 2_000_000)));

    ctx.dataset.customers.push({
      type,
      name: isIndividual
        ? `${local.person.firstName()} ${local.person.lastName()}`
        : local.company.name(),
      country,
      riskRating,
      declaredActivity: activity,
      expectedMonthlyVolume: centsToDecimal(expectedVolumeCents),
      onboardedAt,
    });
    const customerIndex = ctx.dataset.customers.length - 1;

    ctx.dataset.accounts.push({
      customerIndex,
      iban: uniqueIban(ctx, country),
      currency: "EUR",
      status: "active",
      openedAt: onboardedAt,
    });
    const accountIndex = ctx.dataset.accounts.length - 1;
    ctx.accountActiveFrom.set(accountIndex, onboardedAt);

    profiles.push({
      customerIndex,
      accountIndex,
      type,
      country,
      activity,
      monthlyIncomeCents,
      expectedVolumeCents,
      employer: rng.helpers.arrayElement(pool.employers),
      landlord: rng.helpers.arrayElement(pool.landlords),
      utility: rng.helpers.arrayElement(pool.utilities),
      rentCents,
      employees: isIndividual ? [] : rng.helpers.arrayElements(pool.individuals, employeeCount),
    });
  }

  return profiles;
}
