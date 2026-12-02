import type {
  accountStatus,
  counterpartyType,
  customerType,
  riskRating,
  transactionChannel,
  transactionDirection,
  typology,
} from "../schema.js";

export type CustomerType = (typeof customerType.enumValues)[number];
export type RiskRating = (typeof riskRating.enumValues)[number];
export type AccountStatus = (typeof accountStatus.enumValues)[number];
export type CounterpartyType = (typeof counterpartyType.enumValues)[number];
export type TransactionDirection = (typeof transactionDirection.enumValues)[number];
export type TransactionChannel = (typeof transactionChannel.enumValues)[number];
export type Typology = (typeof typology.enumValues)[number];

// Rows reference each other by array index; the seeder turns indexes into database ids.
export interface CustomerSeed {
  type: CustomerType;
  name: string;
  country: string;
  riskRating: RiskRating;
  declaredActivity: string;
  expectedMonthlyVolume: string;
  onboardedAt: Date;
}

export interface AccountSeed {
  customerIndex: number;
  iban: string;
  currency: string;
  status: AccountStatus;
  openedAt: Date;
}

export interface CounterpartySeed {
  name: string;
  country: string;
  type: CounterpartyType;
  iban: string | null;
  accountRef: string | null;
}

export interface TransactionSeed {
  accountIndex: number;
  counterpartyIndex: number | null;
  direction: TransactionDirection;
  amount: string;
  currency: string;
  channel: TransactionChannel;
  reference: string;
  bookedAt: Date;
}

export interface LabelSeed {
  customerIndex: number;
  typology: Typology;
}

export interface Dataset {
  customers: CustomerSeed[];
  accounts: AccountSeed[];
  counterparties: CounterpartySeed[];
  transactions: TransactionSeed[];
  labels: LabelSeed[];
}
