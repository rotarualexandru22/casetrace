import {
  ACCOUNT_STATUSES,
  COUNTERPARTY_TYPES,
  CUSTOMER_TYPES,
  RISK_RATINGS,
  TRANSACTION_CHANNELS,
  TRANSACTION_DIRECTIONS,
  USER_ROLES,
} from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import {
  accountStatus,
  counterpartyType,
  customerType,
  riskRating,
  transactionChannel,
  transactionDirection,
  userRole,
} from "./schema.js";

// Database enums and the shared API schemas are declared separately; they must never drift apart.
describe("database enums match the shared API contract", () => {
  it.each([
    ["customer_type", customerType.enumValues, CUSTOMER_TYPES],
    ["risk_rating", riskRating.enumValues, RISK_RATINGS],
    ["account_status", accountStatus.enumValues, ACCOUNT_STATUSES],
    ["counterparty_type", counterpartyType.enumValues, COUNTERPARTY_TYPES],
    ["transaction_direction", transactionDirection.enumValues, TRANSACTION_DIRECTIONS],
    ["transaction_channel", transactionChannel.enumValues, TRANSACTION_CHANNELS],
    ["user_role", userRole.enumValues, USER_ROLES],
  ] as const)("%s", (_name, dbValues, sharedValues) => {
    expect([...dbValues]).toEqual([...sharedValues]);
  });
});
