import {
  ACCOUNT_STATUSES,
  ALERT_STATUSES,
  CASE_PRIORITIES,
  CASE_STATUSES,
  COUNTERPARTY_TYPES,
  CUSTOMER_TYPES,
  RFI_OUTCOMES,
  RISK_RATINGS,
  RULE_RUN_STATUSES,
  RULE_SEVERITIES,
  TRANSACTION_CHANNELS,
  TRANSACTION_DIRECTIONS,
  TYPOLOGIES,
  USER_ROLES,
} from "@casetrace/shared";
import { describe, expect, it } from "vitest";
import {
  accountStatus,
  alertStatus,
  casePriority,
  caseStatus,
  counterpartyType,
  customerType,
  rfiOutcome,
  riskRating,
  ruleRunStatus,
  ruleSeverity,
  transactionChannel,
  transactionDirection,
  typology,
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
    ["typology", typology.enumValues, TYPOLOGIES],
    ["rule_severity", ruleSeverity.enumValues, RULE_SEVERITIES],
    ["rule_run_status", ruleRunStatus.enumValues, RULE_RUN_STATUSES],
    ["alert_status", alertStatus.enumValues, ALERT_STATUSES],
    ["case_status", caseStatus.enumValues, CASE_STATUSES],
    ["case_priority", casePriority.enumValues, CASE_PRIORITIES],
    ["rfi_outcome", rfiOutcome.enumValues, RFI_OUTCOMES],
  ] as const)("%s", (_name, dbValues, sharedValues) => {
    expect([...dbValues]).toEqual([...sharedValues]);
  });
});
