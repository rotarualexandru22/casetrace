const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Money is handled as integer cents in BigInt, so no amount ever passes through a float.
export function toCents(amount: string): bigint {
  const negative = amount.startsWith("-");
  const [whole = "0", fraction = ""] = amount.replace("-", "").split(".");
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2));
  return negative ? -cents : cents;
}

export function fromCents(cents: bigint): string {
  const absolute = cents < 0n ? -cents : cents;
  const fraction = String(absolute % 100n).padStart(2, "0");
  return `${cents < 0n ? "-" : ""}${absolute / 100n}.${fraction}`;
}

// "38120.5" -> "€38,120.50"; other currencies are written with their code.
export function formatMoney(amount: string, currency = "EUR"): string {
  const text = fromCents(toCents(amount));
  const [whole = "0", fraction = "00"] = text.replace("-", "").split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const symbol = currency === "EUR" ? "€" : `${currency} `;
  return `${text.startsWith("-") ? "-" : ""}${symbol}${grouped}.${fraction}`;
}

export function sumAmounts(amounts: string[]): string {
  return fromCents(amounts.reduce((total, amount) => total + toCents(amount), 0n));
}

// Share of one amount in another, cut (not rounded) to one decimal so 99.99% never reads as 100%.
export function percentOf(part: string, whole: string): string {
  const base = toCents(whole);
  if (base === 0n) return "n/a";
  const tenths = (toCents(part) * 1000n) / base;
  return `${tenths / 10n}.${tenths % 10n}%`;
}

export function formatShare(share: number): string {
  return `${Math.round(share * 1000) / 10}%`;
}

const two = (n: number) => String(n).padStart(2, "0");

// "27 Nov 2025", always in UTC.
export function formatDate(iso: string): string {
  const date = new Date(iso);
  return `${two(date.getUTCDate())} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

// "27 Nov 2025, 14:05"; the surrounding label or column header states UTC.
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return `${formatDate(iso)}, ${two(date.getUTCHours())}:${two(date.getUTCMinutes())}`;
}

export function formatPeriod(start: string, end: string): string {
  const from = formatDate(start);
  const to = formatDate(end);
  return from === to ? from : `${from} to ${to}`;
}

export function alertReference(id: number): string {
  return `AL-${String(id).padStart(4, "0")}`;
}
