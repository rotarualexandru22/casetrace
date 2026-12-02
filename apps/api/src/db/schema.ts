import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

// Enumerated values shared by several tables.
export const customerType = pgEnum("customer_type", ["individual", "business"]);
export const riskRating = pgEnum("risk_rating", ["low", "medium", "high"]);
export const accountStatus = pgEnum("account_status", ["active", "dormant", "closed"]);
export const counterpartyType = pgEnum("counterparty_type", [
  "individual",
  "business",
  "crypto_exchange",
  "utility_provider",
  "tax_authority",
]);
export const transactionDirection = pgEnum("transaction_direction", ["in", "out"]);
export const transactionChannel = pgEnum("transaction_channel", [
  "transfer",
  "card",
  "cash",
  "crypto",
  "p2p",
]);
export const typology = pgEnum("typology", [
  "structuring",
  "pass_through",
  "funnel",
  "high_risk_jurisdiction",
  "profile_deviation",
  "shell_company",
  "p2p_crypto",
]);

// Auto-increment primary key shared by every table.
const id = () => bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

export const customers = pgTable(
  "customers",
  {
    id: id(),
    type: customerType().notNull(),
    name: text().notNull(),
    country: char({ length: 2 }).notNull(),
    riskRating: riskRating().notNull(),
    declaredActivity: text().notNull(),
    // Declared expected monthly turnover: incoming plus outgoing amounts.
    expectedMonthlyVolume: numeric({ precision: 18, scale: 2 }).notNull(),
    onboardedAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("customers_country_iso", sql`${t.country} ~ '^[A-Z]{2}$'`),
    check("customers_expected_volume_non_negative", sql`${t.expectedMonthlyVolume} >= 0`),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    customerId: bigint({ mode: "number" })
      .notNull()
      .references(() => customers.id),
    iban: text().notNull(),
    currency: char({ length: 3 }).notNull().default("EUR"),
    status: accountStatus().notNull().default("active"),
    openedAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("accounts_iban_key").on(t.iban),
    index("accounts_customer_id_idx").on(t.customerId),
    check("accounts_currency_iso", sql`${t.currency} ~ '^[A-Z]{3}$'`),
  ],
);

export const counterparties = pgTable(
  "counterparties",
  {
    id: id(),
    name: text().notNull(),
    country: char({ length: 2 }).notNull(),
    type: counterpartyType().notNull(),
    iban: text(),
    // Non-IBAN account number or crypto wallet address.
    accountRef: text(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("counterparties_iban_key").on(t.iban),
    unique("counterparties_account_ref_key").on(t.accountRef),
    check("counterparties_country_iso", sql`${t.country} ~ '^[A-Z]{2}$'`),
    check(
      "counterparties_has_reference",
      sql`${t.iban} IS NOT NULL OR ${t.accountRef} IS NOT NULL`,
    ),
  ],
);

export const transactions = pgTable(
  "transactions",
  {
    id: id(),
    accountId: bigint({ mode: "number" })
      .notNull()
      .references(() => accounts.id),
    // Empty only for cash, which has no counterparty.
    counterpartyId: bigint({ mode: "number" }).references(() => counterparties.id),
    direction: transactionDirection().notNull(),
    amount: numeric({ precision: 18, scale: 2 }).notNull(),
    currency: char({ length: 3 }).notNull().default("EUR"),
    channel: transactionChannel().notNull(),
    reference: text().notNull().default(""),
    bookedAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("transactions_account_booked_at_idx").on(t.accountId, t.bookedAt),
    index("transactions_counterparty_id_idx").on(t.counterpartyId),
    index("transactions_booked_at_idx").on(t.bookedAt),
    check("transactions_amount_positive", sql`${t.amount} > 0`),
    check("transactions_currency_iso", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    check(
      "transactions_counterparty_unless_cash",
      sql`${t.channel} = 'cash' OR ${t.counterpartyId} IS NOT NULL`,
    ),
  ],
);

// Ground truth for injected scenarios; hidden from analysts and used only for backtesting.
export const syntheticLabels = pgTable(
  "synthetic_labels",
  {
    id: id(),
    customerId: bigint({ mode: "number" })
      .notNull()
      .references(() => customers.id),
    typology: typology().notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique("synthetic_labels_customer_typology_key").on(t.customerId, t.typology)],
);
