import { base, Faker } from "@faker-js/faker";
import { centsToDecimal, eurosToCents } from "./money.js";
import { FALLBACK_LOCALE, HOME_COUNTRIES } from "./reference-data.js";
import type {
  Dataset,
  TransactionChannel,
  TransactionDirection,
  TransactionSeed,
} from "./types.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Shared state for one generator run: seeded randomness, the time window and the rows built so far.
export interface GeneratorContext {
  rng: Faker;
  localFakers: Map<string, Faker>;
  start: Date;
  end: Date;
  dataset: Dataset;
  usedIbans: Set<string>;
  // Earliest booking time per account, so nothing is booked before the account opened.
  accountActiveFrom: Map<number, Date>;
}

// Creates a context whose randomness depends only on the seed.
export function createContext(seed: number, start: Date, end: Date): GeneratorContext {
  const rng = new Faker({ locale: [FALLBACK_LOCALE, base] });
  rng.seed(seed);

  const localFakers = new Map<string, Faker>();
  HOME_COUNTRIES.forEach(({ code, locale }, i) => {
    const local = new Faker({ locale: [locale, FALLBACK_LOCALE, base] });
    local.seed(seed + i + 1);
    localFakers.set(code, local);
  });

  return {
    rng,
    localFakers,
    start,
    end,
    dataset: { customers: [], accounts: [], counterparties: [], transactions: [], labels: [] },
    usedIbans: new Set(),
    accountActiveFrom: new Map(),
  };
}

// Returns the locale-specific faker for a country, or the default one.
export function fakerFor(ctx: GeneratorContext, country: string): Faker {
  return ctx.localFakers.get(country) ?? ctx.rng;
}

// Random amount in cents between two whole-euro bounds, inclusive.
export function randomCents(ctx: GeneratorContext, minEuros: number, maxEuros: number): number {
  return ctx.rng.number.int({ min: eurosToCents(minEuros), max: eurosToCents(maxEuros) });
}

// Random whole-euro amount rounded to a step, e.g. ATM withdrawals in multiples of 10.
export function randomRoundCents(
  ctx: GeneratorContext,
  minEuros: number,
  maxEuros: number,
  stepEuros: number,
): number {
  const steps = ctx.rng.number.int({
    min: Math.ceil(minEuros / stepEuros),
    max: Math.floor(maxEuros / stepEuros),
  });
  return eurosToCents(steps * stepEuros);
}

// First day (UTC) of every month in the window.
export function monthStarts(ctx: GeneratorContext): Date[] {
  const months: Date[] = [];
  const cursor = new Date(Date.UTC(ctx.start.getUTCFullYear(), ctx.start.getUTCMonth(), 1));
  while (cursor < ctx.end) {
    months.push(new Date(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

// Number of days in the month that starts at monthStart.
export function daysInMonth(monthStart: Date): number {
  return new Date(
    Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0),
  ).getUTCDate();
}

// A random time on the given day of the month, between two hours (UTC).
export function timeOnDay(
  ctx: GeneratorContext,
  monthStart: Date,
  day: number,
  fromHour = 7,
  toHour = 22,
): Date {
  const minutes = ctx.rng.number.int({ min: fromHour * 60, max: toHour * 60 - 1 });
  return new Date(monthStart.getTime() + (day - 1) * DAY_MS + minutes * 60 * 1000);
}

// A random time on a random day of the month.
export function randomTimeInMonth(ctx: GeneratorContext, monthStart: Date): Date {
  const day = ctx.rng.number.int({ min: 1, max: daysInMonth(monthStart) });
  return timeOnDay(ctx, monthStart, day);
}

// A random moment in the window (not before `notBefore`), leaving room at the end for follow-ups.
export function randomTimeInWindow(
  ctx: GeneratorContext,
  reserveDays = 0,
  notBefore: Date = ctx.start,
): Date {
  const earliest = Math.max(ctx.start.getTime(), notBefore.getTime());
  const latest = Math.max(earliest + 1, ctx.end.getTime() - reserveDays * DAY_MS);
  return new Date(ctx.rng.number.int({ min: earliest, max: latest - 1 }));
}

// Returns a new date shifted by whole hours.
export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * HOUR_MS);
}

// Returns a new date shifted by whole days.
export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

// Returns a unique, checksum-valid synthetic IBAN for the country.
export function uniqueIban(ctx: GeneratorContext, country: string): string {
  for (;;) {
    const iban = ctx.rng.finance.iban({ formatted: false, countryCode: country });
    if (!ctx.usedIbans.has(iban)) {
      ctx.usedIbans.add(iban);
      return iban;
    }
  }
}

export interface NewTransaction {
  accountIndex: number;
  counterpartyIndex: number | null;
  direction: TransactionDirection;
  cents: number;
  channel: TransactionChannel;
  reference: string;
  bookedAt: Date;
}

// Records a transaction unless it falls outside the window or before the account opened.
export function addTransaction(ctx: GeneratorContext, tx: NewTransaction): boolean {
  const activeFrom = ctx.accountActiveFrom.get(tx.accountIndex) ?? ctx.start;
  if (tx.bookedAt < activeFrom || tx.bookedAt >= ctx.end || tx.cents <= 0) {
    return false;
  }
  const row: TransactionSeed = {
    accountIndex: tx.accountIndex,
    counterpartyIndex: tx.counterpartyIndex,
    direction: tx.direction,
    amount: centsToDecimal(tx.cents),
    currency: "EUR",
    channel: tx.channel,
    reference: tx.reference,
    bookedAt: tx.bookedAt,
  };
  ctx.dataset.transactions.push(row);
  return true;
}
