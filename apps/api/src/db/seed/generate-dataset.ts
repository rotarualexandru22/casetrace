import { createContext } from "./context.js";
import { buildCounterpartyPool } from "./counterparty-pool.js";
import { createCustomers, type CustomerProfile } from "./customers.js";
import { generateBusinessActivity, generateIndividualActivity } from "./normal-activity.js";
import {
  injectFunnel,
  injectHighRiskJurisdiction,
  injectNearMisses,
  injectP2pCrypto,
  injectPassThrough,
  injectProfileDeviation,
  injectShellCompany,
  injectStructuring,
} from "./scenarios.js";
import type { Dataset } from "./types.js";

export const DEFAULT_SEED = 42;
// Twelve months of history, ending at a fixed date so every run produces the same data.
export const DEFAULT_START = new Date("2025-11-01T00:00:00Z");
export const DEFAULT_END = new Date("2026-11-01T00:00:00Z");

const INDIVIDUALS = 150;
const BUSINESSES = 50;
const PER_TYPOLOGY = 5;
const NEAR_MISSES = 6;

export interface GenerateOptions {
  seed?: number;
  start?: Date;
  end?: Date;
}

// Builds the full synthetic dataset in memory; the same options always give the same result.
export function generateDataset(options: GenerateOptions = {}): Dataset {
  const ctx = createContext(
    options.seed ?? DEFAULT_SEED,
    options.start ?? DEFAULT_START,
    options.end ?? DEFAULT_END,
  );
  const pool = buildCounterpartyPool(ctx);
  const profiles = createCustomers(ctx, pool, { individuals: INDIVIDUALS, businesses: BUSINESSES });

  // Shuffle once, then hand out distinct customers to each scenario.
  const individuals = ctx.rng.helpers.shuffle(profiles.filter((p) => p.type === "individual"));
  const businesses = ctx.rng.helpers.shuffle(profiles.filter((p) => p.type === "business"));
  const take = (list: CustomerProfile[]) => list.splice(0, PER_TYPOLOGY);

  const structuring = take(individuals);
  const passThrough = take(individuals);
  const funnel = take(individuals);
  const profileDeviation = take(individuals);
  const p2pCrypto = take(individuals);
  const highRisk = take(businesses);
  const shell = new Set(take(businesses));
  const oneCashDeposit = individuals.splice(0, NEAR_MISSES);
  const oneWindfall = individuals.splice(0, NEAR_MISSES);

  for (const profile of profiles) {
    if (profile.type === "individual") {
      generateIndividualActivity(ctx, pool, profile);
    } else if (!shell.has(profile)) {
      generateBusinessActivity(ctx, pool, profile);
    }
  }

  structuring.forEach((c) => injectStructuring(ctx, c));
  passThrough.forEach((c) => injectPassThrough(ctx, pool, c));
  funnel.forEach((c) => injectFunnel(ctx, pool, c));
  profileDeviation.forEach((c) => injectProfileDeviation(ctx, pool, c));
  p2pCrypto.forEach((c) => injectP2pCrypto(ctx, pool, c));
  highRisk.forEach((c) => injectHighRiskJurisdiction(ctx, pool, c));
  shell.forEach((c) => injectShellCompany(ctx, pool, c));
  injectNearMisses(ctx, pool, oneCashDeposit, oneWindfall);

  // Chronological order, so transaction ids follow booking time.
  ctx.dataset.transactions.sort((a, b) => a.bookedAt.getTime() - b.bookedAt.getTime());
  ctx.dataset.labels.sort((a, b) => a.customerIndex - b.customerIndex);
  return ctx.dataset;
}
