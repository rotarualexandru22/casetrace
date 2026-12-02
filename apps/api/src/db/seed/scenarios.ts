import {
  addDays,
  addHours,
  addTransaction,
  monthStarts,
  randomCents,
  randomTimeInMonth,
  randomTimeInWindow,
  type GeneratorContext,
} from "./context.js";
import type { CounterpartyPool } from "./counterparty-pool.js";
import type { CustomerProfile } from "./customers.js";
import { shareOfCents } from "./money.js";
import { splitCents } from "./normal-activity.js";
import { CRYPTO_P2P_REFERENCES, FUNNEL_REFERENCES } from "./reference-data.js";
import type { Typology } from "./types.js";

// Records the hidden ground-truth label for a scenario customer.
function label(ctx: GeneratorContext, c: CustomerProfile, typology: Typology): void {
  ctx.dataset.labels.push({ customerIndex: c.customerIndex, typology });
}

// Picks a moment after the account opened and early enough for follow-up transactions.
function episodeStart(ctx: GeneratorContext, c: CustomerProfile, reserveDays: number): Date {
  const activeFrom = ctx.accountActiveFrom.get(c.accountIndex) ?? ctx.start;
  return randomTimeInWindow(ctx, reserveDays, activeFrom);
}

// Structuring: several cash deposits just below 10,000 EUR within a few days.
export function injectStructuring(ctx: GeneratorContext, c: CustomerProfile): void {
  const { rng } = ctx;
  for (let episode = rng.number.int({ min: 2, max: 3 }); episode > 0; episode--) {
    const start = episodeStart(ctx, c, 10);
    const days = rng.helpers.arrayElements(
      [0, 1, 2, 3, 4, 5, 6],
      rng.number.int({ min: 3, max: 5 }),
    );
    for (const day of days) {
      addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: null,
        direction: "in",
        cents: randomCents(ctx, 9000, 9950),
        channel: "cash",
        reference: "Cash deposit",
        bookedAt: addHours(addDays(start, day), rng.number.int({ min: 0, max: 8 })),
      });
    }
  }
  label(ctx, c, "structuring");
}

// Pass-through: money arrives and almost all of it leaves again within hours.
export function injectPassThrough(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  c: CustomerProfile,
): void {
  const { rng } = ctx;
  for (let episode = rng.number.int({ min: 4, max: 8 }); episode > 0; episode--) {
    const arrival = episodeStart(ctx, c, 3);
    const inflow = randomCents(ctx, 3000, 25_000);
    addTransaction(ctx, {
      accountIndex: c.accountIndex,
      counterpartyIndex: rng.helpers.arrayElement([...pool.individuals, ...pool.businessPartners]),
      direction: "in",
      cents: inflow,
      channel: "transfer",
      reference: rng.helpers.arrayElement(["Loan repayment", "Invoice", "Transfer"]),
      bookedAt: arrival,
    });

    const forwarded = shareOfCents(inflow, rng.number.float({ min: 0.9, max: 0.98 }));
    for (const cents of splitCents(ctx, forwarded, rng.number.int({ min: 1, max: 2 }))) {
      addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: rng.helpers.arrayElement(pool.foreignBusinesses),
        direction: "out",
        cents,
        channel: "transfer",
        reference: "Payment",
        bookedAt: addHours(arrival, rng.number.int({ min: 1, max: 20 })),
      });
    }
  }
  label(ctx, c, "pass_through");
}

// Many-to-one funnel: many unrelated senders pay in, then the total is moved abroad.
export function injectFunnel(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  c: CustomerProfile,
): void {
  const { rng } = ctx;
  for (let episode = rng.number.int({ min: 1, max: 2 }); episode > 0; episode--) {
    const start = episodeStart(ctx, c, 14);
    const spreadDays = rng.number.int({ min: 3, max: 10 });
    const senders = rng.helpers.arrayElements(
      pool.individuals,
      rng.number.int({ min: 15, max: 35 }),
    );
    let collected = 0;
    for (const sender of senders) {
      const cents = randomCents(ctx, 150, 1500);
      const booked = addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: sender,
        direction: "in",
        cents,
        channel: rng.helpers.arrayElement(["p2p", "transfer"] as const),
        reference: rng.helpers.arrayElement(FUNNEL_REFERENCES),
        bookedAt: addHours(start, rng.number.int({ min: 0, max: spreadDays * 24 })),
      });
      if (booked) collected += cents;
    }

    const forwarded = shareOfCents(collected, rng.number.float({ min: 0.85, max: 0.95 }));
    const lastInflow = addDays(start, spreadDays);
    for (const cents of splitCents(ctx, forwarded, rng.number.int({ min: 1, max: 3 }))) {
      addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: rng.helpers.arrayElement(pool.foreignBusinesses),
        direction: "out",
        cents,
        channel: "transfer",
        reference: "Payment",
        bookedAt: addHours(lastInflow, rng.number.int({ min: 2, max: 48 })),
      });
    }
  }
  label(ctx, c, "funnel");
}

// High-risk jurisdiction exposure: transfers to and from counterparties in listed countries.
export function injectHighRiskJurisdiction(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  c: CustomerProfile,
): void {
  const { rng } = ctx;
  for (let i = rng.number.int({ min: 3, max: 6 }); i > 0; i--) {
    addTransaction(ctx, {
      accountIndex: c.accountIndex,
      counterpartyIndex: rng.helpers.arrayElement(pool.highRisk),
      direction: rng.helpers.arrayElement(["in", "out"] as const),
      cents: randomCents(ctx, 2000, 40_000),
      channel: "transfer",
      reference: rng.helpers.arrayElement(["Invoice", "Consulting fee", "Goods"]),
      bookedAt: episodeStart(ctx, c, 0),
    });
  }
  label(ctx, c, "high_risk_jurisdiction");
}

// Profile deviation: one or two months with turnover several times the declared volume.
export function injectProfileDeviation(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  c: CustomerProfile,
): void {
  const { rng } = ctx;
  const activeFrom = ctx.accountActiveFrom.get(c.accountIndex) ?? ctx.start;
  const eligibleMonths = monthStarts(ctx).filter((m) => m >= activeFrom);
  const months = rng.helpers.arrayElements(eligibleMonths, rng.number.int({ min: 1, max: 2 }));

  for (const month of months) {
    // Inflows and outflows together reach roughly 4 to 8 times the declared turnover.
    const inflowTotal = shareOfCents(
      c.expectedVolumeCents,
      rng.number.float({ min: 2.5, max: 4.5 }),
    );
    for (const cents of splitCents(ctx, inflowTotal, rng.number.int({ min: 2, max: 4 }))) {
      addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: rng.helpers.arrayElement(pool.businessPartners),
        direction: "in",
        cents,
        channel: "transfer",
        reference: rng.helpers.arrayElement(["Consulting", "Commission", "Services"]),
        bookedAt: randomTimeInMonth(ctx, month),
      });
    }
    const outflowTotal = shareOfCents(inflowTotal, rng.number.float({ min: 0.6, max: 0.9 }));
    for (const cents of splitCents(ctx, outflowTotal, rng.number.int({ min: 2, max: 5 }))) {
      addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: rng.helpers.arrayElement([
          ...pool.businessPartners,
          ...pool.individuals,
        ]),
        direction: "out",
        cents,
        channel: "transfer",
        reference: "Transfer",
        bookedAt: randomTimeInMonth(ctx, month),
      });
    }
  }
  label(ctx, c, "profile_deviation");
}

// Shell company: high turnover, no payroll, rent, utilities or taxes, and funds leave quickly abroad.
export function injectShellCompany(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  c: CustomerProfile,
): void {
  const { rng } = ctx;
  for (const month of monthStarts(ctx)) {
    for (let i = rng.number.int({ min: 6, max: 15 }); i > 0; i--) {
      const arrival = randomTimeInMonth(ctx, month);
      const inflow = randomCents(ctx, 10_000, 60_000);
      const booked = addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: rng.helpers.arrayElement([
          ...pool.businessPartners,
          ...pool.foreignBusinesses,
        ]),
        direction: "in",
        cents: inflow,
        channel: "transfer",
        reference: `Invoice ${rng.string.numeric(6)}`,
        bookedAt: arrival,
      });
      if (!booked) continue;
      addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: rng.helpers.arrayElement(pool.foreignBusinesses),
        direction: "out",
        cents: shareOfCents(inflow, rng.number.float({ min: 0.9, max: 0.99 })),
        channel: "transfer",
        reference: "Service fee",
        bookedAt: addHours(arrival, rng.number.int({ min: 2, max: 48 })),
      });
    }
  }
  label(ctx, c, "shell_company");
}

// P2P crypto: many small P2P payments with crypto references, then a transfer to an exchange.
export function injectP2pCrypto(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  c: CustomerProfile,
): void {
  const { rng } = ctx;
  for (let episode = rng.number.int({ min: 2, max: 4 }); episode > 0; episode--) {
    const start = episodeStart(ctx, c, 10);
    const spreadDays = rng.number.int({ min: 1, max: 5 });
    const senders = rng.helpers.arrayElements(
      pool.individuals,
      rng.number.int({ min: 10, max: 25 }),
    );
    let collected = 0;
    for (const sender of senders) {
      const cents = randomCents(ctx, 50, 500);
      const booked = addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: sender,
        direction: "in",
        cents,
        channel: "p2p",
        reference: rng.helpers.arrayElement(CRYPTO_P2P_REFERENCES),
        bookedAt: addHours(start, rng.number.int({ min: 0, max: spreadDays * 24 })),
      });
      if (booked) collected += cents;
    }

    const sentToExchange = shareOfCents(collected, rng.number.float({ min: 0.8, max: 1 }));
    const exchange = rng.helpers.arrayElement(pool.exchanges);
    for (const cents of splitCents(ctx, sentToExchange, rng.number.int({ min: 1, max: 2 }))) {
      addTransaction(ctx, {
        accountIndex: c.accountIndex,
        counterpartyIndex: exchange,
        direction: "out",
        cents,
        channel: "transfer",
        reference: "Deposit",
        bookedAt: addHours(addDays(start, spreadDays), rng.number.int({ min: 12, max: 72 })),
      });
    }
  }
  label(ctx, c, "p2p_crypto");
}

// Unlabelled look-alikes that a good rule should not flag: one large cash deposit, one windfall.
export function injectNearMisses(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  oneCashDeposit: CustomerProfile[],
  oneWindfall: CustomerProfile[],
): void {
  const { rng } = ctx;
  for (const c of oneCashDeposit) {
    addTransaction(ctx, {
      accountIndex: c.accountIndex,
      counterpartyIndex: null,
      direction: "in",
      cents: randomCents(ctx, 9000, 9900),
      channel: "cash",
      reference: "Cash deposit",
      bookedAt: episodeStart(ctx, c, 0),
    });
  }
  for (const c of oneWindfall) {
    addTransaction(ctx, {
      accountIndex: c.accountIndex,
      counterpartyIndex: rng.helpers.arrayElement(pool.businessPartners),
      direction: "in",
      cents: shareOfCents(c.expectedVolumeCents, rng.number.float({ min: 3, max: 5 })),
      channel: "transfer",
      reference: rng.helpers.arrayElement(["Property sale", "Inheritance"]),
      bookedAt: episodeStart(ctx, c, 0),
    });
  }
}
