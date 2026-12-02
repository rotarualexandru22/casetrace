// Money is handled as integer cents and only turned into a decimal string at the end,
// so no floating-point rounding can creep into stored amounts.

// Converts whole euros to cents.
export function eurosToCents(euros: number): number {
  if (!Number.isSafeInteger(euros)) {
    throw new RangeError(`Expected whole euros, got ${euros}`);
  }
  return euros * 100;
}

// Formats integer cents as a numeric(18,2) string, e.g. 123456 -> "1234.56".
export function centsToDecimal(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new RangeError(`Expected non-negative integer cents, got ${cents}`);
  }
  const rest = cents % 100;
  const euros = (cents - rest) / 100;
  return `${euros}.${String(rest).padStart(2, "0")}`;
}

// Returns the share of an amount in cents, rounded to the nearest cent.
export function shareOfCents(cents: number, ratio: number): number {
  return Math.round(cents * ratio);
}
