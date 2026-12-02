import {
  de,
  de_AT,
  en,
  en_IE,
  es,
  fi,
  fr,
  it,
  nl,
  nl_BE,
  pt_PT,
  type LocaleDefinition,
} from "@faker-js/faker";

// Eurozone countries where the fictional bank's customers live, with relative weights.
export const HOME_COUNTRIES: { code: string; weight: number; locale: LocaleDefinition }[] = [
  { code: "DE", weight: 22, locale: de },
  { code: "FR", weight: 18, locale: fr },
  { code: "IT", weight: 14, locale: it },
  { code: "ES", weight: 12, locale: es },
  { code: "NL", weight: 10, locale: nl },
  { code: "BE", weight: 7, locale: nl_BE },
  { code: "AT", weight: 6, locale: de_AT },
  { code: "IE", weight: 4, locale: en_IE },
  { code: "PT", weight: 4, locale: pt_PT },
  { code: "FI", weight: 3, locale: fi },
];

export const FALLBACK_LOCALE = en;

// Non-eurozone countries with IBANs, used for cross-border business counterparties.
export const FOREIGN_COUNTRIES = ["AE", "TR", "GE", "RS", "AL", "MD", "LB"];

// FATF "call for action" jurisdictions; the configurable rule list is researched in M3.
export const HIGH_RISK_COUNTRIES = ["KP", "IR", "MM"];

// Countries that use IBANs; others get a plain account reference instead.
export const IBAN_COUNTRIES = new Set([
  ...HOME_COUNTRIES.map((c) => c.code),
  ...FOREIGN_COUNTRIES,
  "IR",
  "LT",
  "MT",
  "EE",
]);

// Fictional crypto exchanges; any resemblance to real companies is unintended.
export const CRYPTO_EXCHANGES: { name: string; country: string }[] = [
  { name: "Northwind Digital Exchange", country: "LT" },
  { name: "Larkspur Coin Market", country: "MT" },
  { name: "Quillmoor Token Exchange", country: "EE" },
  { name: "Fennhaven Crypto Hub", country: "LT" },
];

export const INDIVIDUAL_ACTIVITIES = [
  "Software developer",
  "Teacher",
  "Nurse",
  "Sales manager",
  "Electrician",
  "Accountant",
  "Graphic designer",
  "Delivery driver",
  "Civil servant",
  "Retired",
  "Student",
  "Pharmacist",
];

export const BUSINESS_ACTIVITIES = [
  "IT consulting",
  "Restaurant",
  "Retail shop",
  "Construction",
  "Logistics",
  "Marketing agency",
  "Import and export",
  "Car dealership",
  "Real estate services",
  "E-commerce",
];

// Activities that legitimately deposit cash every week.
export const CASH_INTENSIVE_ACTIVITIES = new Set(["Restaurant", "Retail shop"]);

export const UTILITY_SUFFIXES = ["Energy", "Power", "Water", "Telecom"];

export const P2P_REFERENCES = ["Dinner", "Gift", "Shared bill", "Concert tickets", "Thanks!"];

export const CRYPTO_P2P_REFERENCES = ["BTC", "USDT", "crypto", "BTC sale", "USDT trade", "ETH"];

export const FUNNEL_REFERENCES = ["For you", "Thanks", "Order", "Rent share", "Payment", "Help"];
