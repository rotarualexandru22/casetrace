import {
  addTransaction,
  daysInMonth,
  monthStarts,
  randomCents,
  randomRoundCents,
  randomTimeInMonth,
  timeOnDay,
  type GeneratorContext,
} from "./context.js";
import type { CounterpartyPool } from "./counterparty-pool.js";
import type { CustomerProfile } from "./customers.js";
import { shareOfCents } from "./money.js";
import { CASH_INTENSIVE_ACTIVITIES, P2P_REFERENCES } from "./reference-data.js";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// Formats a month as e.g. "Oct 2026" for payment references.
function monthLabel(monthStart: Date): string {
  return `${MONTH_NAMES[monthStart.getUTCMonth()] ?? ""} ${monthStart.getUTCFullYear()}`;
}

// Splits a total into a number of random parts that add up to it exactly.
export function splitCents(ctx: GeneratorContext, total: number, parts: number): number[] {
  const weights = Array.from({ length: parts }, () => ctx.rng.number.float({ min: 0.5, max: 1.5 }));
  const sum = weights.reduce((a, b) => a + b, 0);
  const amounts = weights.map((w) => Math.floor((total * w) / sum));
  const remainder = total - amounts.reduce((a, b) => a + b, 0);
  amounts[0] = (amounts[0] ?? 0) + remainder;
  return amounts;
}

// Salary, rent, bills, card spending, cash withdrawals and small transfers between friends.
export function generateIndividualActivity(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  c: CustomerProfile,
): void {
  const { rng } = ctx;
  const accountIndex = c.accountIndex;

  for (const month of monthStarts(ctx)) {
    const salaryVariation = rng.number.float({ min: 0.97, max: 1.03 });
    addTransaction(ctx, {
      accountIndex,
      counterpartyIndex: c.employer,
      direction: "in",
      cents: shareOfCents(c.monthlyIncomeCents, salaryVariation),
      channel: "transfer",
      reference: `Salary ${monthLabel(month)}`,
      bookedAt: timeOnDay(ctx, month, rng.number.int({ min: 25, max: 28 }), 6, 9),
    });

    addTransaction(ctx, {
      accountIndex,
      counterpartyIndex: c.landlord,
      direction: "out",
      cents: c.rentCents,
      channel: "transfer",
      reference: `Rent ${monthLabel(month)}`,
      bookedAt: timeOnDay(ctx, month, rng.number.int({ min: 1, max: 3 }), 6, 9),
    });

    for (let i = rng.number.int({ min: 1, max: 2 }); i > 0; i--) {
      addTransaction(ctx, {
        accountIndex,
        counterpartyIndex: i === 1 ? c.utility : rng.helpers.arrayElement(pool.utilities),
        direction: "out",
        cents: randomCents(ctx, 35, 160),
        channel: "transfer",
        reference: rng.helpers.arrayElement(["Electricity", "Internet", "Water", "Mobile"]),
        bookedAt: timeOnDay(ctx, month, rng.number.int({ min: 5, max: 20 })),
      });
    }

    for (let i = rng.number.int({ min: 10, max: 22 }); i > 0; i--) {
      const isLarger = rng.number.float() < 0.25;
      addTransaction(ctx, {
        accountIndex,
        counterpartyIndex: rng.helpers.arrayElement(pool.merchants),
        direction: "out",
        cents: isLarger ? randomCents(ctx, 60, 250) : randomCents(ctx, 4, 60),
        channel: "card",
        reference: "Card payment",
        bookedAt: randomTimeInMonth(ctx, month),
      });
    }

    for (let i = rng.number.int({ min: 0, max: 3 }); i > 0; i--) {
      addTransaction(ctx, {
        accountIndex,
        counterpartyIndex: rng.helpers.arrayElement(pool.individuals),
        direction: rng.helpers.arrayElement(["in", "out"] as const),
        cents: randomCents(ctx, 10, 200),
        channel: "p2p",
        reference: rng.helpers.arrayElement(P2P_REFERENCES),
        bookedAt: randomTimeInMonth(ctx, month),
      });
    }

    for (let i = rng.number.int({ min: 0, max: 2 }); i > 0; i--) {
      addTransaction(ctx, {
        accountIndex,
        counterpartyIndex: null,
        direction: "out",
        cents: randomRoundCents(ctx, 50, 300, 10),
        channel: "cash",
        reference: "ATM withdrawal",
        bookedAt: randomTimeInMonth(ctx, month),
      });
    }
  }
}

// Revenue, suppliers, payroll, rent, utilities, quarterly VAT and, for cash businesses, deposits.
export function generateBusinessActivity(
  ctx: GeneratorContext,
  pool: CounterpartyPool,
  c: CustomerProfile,
): void {
  const { rng } = ctx;
  const accountIndex = c.accountIndex;
  const taxOffice = pool.taxOffices.get(c.country) ?? pool.businessPartners[0] ?? 0;
  const isCashIntensive = CASH_INTENSIVE_ACTIVITIES.has(c.activity);
  const salaries = c.employees.map(() => randomCents(ctx, 2000, 4500));

  monthStarts(ctx).forEach((month, monthNumber) => {
    const revenueCents = shareOfCents(
      c.monthlyIncomeCents,
      rng.number.float({ min: 0.85, max: 1.15 }),
    );
    // Cash businesses take part of their revenue in cash instead of transfers.
    const cashShare = isCashIntensive ? rng.number.float({ min: 0.2, max: 0.4 }) : 0;
    const transferRevenue = shareOfCents(revenueCents, 1 - cashShare);

    for (const cents of splitCents(ctx, transferRevenue, rng.number.int({ min: 8, max: 20 }))) {
      addTransaction(ctx, {
        accountIndex,
        counterpartyIndex: rng.helpers.arrayElement(pool.businessPartners),
        direction: "in",
        cents,
        channel: "transfer",
        reference: `Invoice ${rng.string.numeric(6)}`,
        bookedAt: randomTimeInMonth(ctx, month),
      });
    }

    if (isCashIntensive) {
      const cashRevenue = revenueCents - transferRevenue;
      const deposits = Math.ceil(daysInMonth(month) / 7);
      for (const cents of splitCents(ctx, cashRevenue, deposits)) {
        addTransaction(ctx, {
          accountIndex,
          counterpartyIndex: null,
          direction: "in",
          cents,
          channel: "cash",
          reference: "Cash deposit",
          bookedAt: randomTimeInMonth(ctx, month),
        });
      }
    }

    const supplierTotal = shareOfCents(revenueCents, rng.number.float({ min: 0.35, max: 0.5 }));
    for (const cents of splitCents(ctx, supplierTotal, rng.number.int({ min: 3, max: 8 }))) {
      addTransaction(ctx, {
        accountIndex,
        counterpartyIndex: rng.helpers.arrayElement(pool.businessPartners),
        direction: "out",
        cents,
        channel: "transfer",
        reference: `Supplier invoice ${rng.string.numeric(6)}`,
        bookedAt: randomTimeInMonth(ctx, month),
      });
    }

    const payday = rng.number.int({ min: 25, max: 28 });
    c.employees.forEach((employee, i) => {
      addTransaction(ctx, {
        accountIndex,
        counterpartyIndex: employee,
        direction: "out",
        cents: salaries[i] ?? 0,
        channel: "transfer",
        reference: `Salary ${monthLabel(month)}`,
        bookedAt: timeOnDay(ctx, month, payday, 6, 9),
      });
    });

    addTransaction(ctx, {
      accountIndex,
      counterpartyIndex: c.landlord,
      direction: "out",
      cents: c.rentCents,
      channel: "transfer",
      reference: `Office rent ${monthLabel(month)}`,
      bookedAt: timeOnDay(ctx, month, rng.number.int({ min: 1, max: 5 }), 6, 9),
    });

    for (let i = rng.number.int({ min: 1, max: 2 }); i > 0; i--) {
      addTransaction(ctx, {
        accountIndex,
        counterpartyIndex: i === 1 ? c.utility : rng.helpers.arrayElement(pool.utilities),
        direction: "out",
        cents: randomCents(ctx, 150, 1200),
        channel: "transfer",
        reference: rng.helpers.arrayElement(["Electricity", "Internet", "Water", "Telecom"]),
        bookedAt: timeOnDay(ctx, month, rng.number.int({ min: 5, max: 20 })),
      });
    }

    // VAT is paid every third month, about 8% of the quarter's revenue.
    if (monthNumber % 3 === 2) {
      addTransaction(ctx, {
        accountIndex,
        counterpartyIndex: taxOffice,
        direction: "out",
        cents: shareOfCents(c.monthlyIncomeCents * 3, rng.number.float({ min: 0.06, max: 0.1 })),
        channel: "transfer",
        reference: "VAT payment",
        bookedAt: timeOnDay(ctx, month, rng.number.int({ min: 10, max: 20 })),
      });
    }
  });
}
