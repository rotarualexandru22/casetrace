import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

// Enumerated values shared by several tables.
export const customerType = pgEnum("customer_type", ["individual", "business"]);
export const riskRating = pgEnum("risk_rating", ["low", "medium", "high"]);
export const accountStatus = pgEnum("account_status", ["active", "dormant", "closed"]);
export const relatedPartyRole = pgEnum("related_party_role", ["director", "owner"]);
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
export const userRole = pgEnum("user_role", ["analyst", "qa", "admin"]);
export const ruleSeverity = pgEnum("rule_severity", ["low", "medium", "high"]);
export const ruleRunStatus = pgEnum("rule_run_status", ["running", "completed", "failed"]);
export const alertStatus = pgEnum("alert_status", [
  "open",
  "in_review",
  "closed_false_positive",
  "escalated",
]);

export const alertCloseReason = pgEnum("alert_close_reason", [
  "explained_by_profile",
  "documented_activity",
  "duplicate",
  "data_error",
  "other",
]);

export const caseStatus = pgEnum("case_status", [
  "open",
  "in_progress",
  "pending_rfi",
  "pending_qa",
  "closed_reviewed",
  "closed_escalated",
]);
export const investigationOutcome = pgEnum("investigation_outcome", [
  "close_after_review",
  "escalate",
]);
export const redFlagOrigin = pgEnum("red_flag_origin", ["suggested", "manual"]);
export const redFlagDecision = pgEnum("red_flag_decision", ["confirmed", "dismissed"]);
export const qaResult = pgEnum("qa_result", ["approved", "returned"]);
export const casePriority = pgEnum("case_priority", ["low", "medium", "high"]);
export const rfiOutcome = pgEnum("rfi_outcome", ["satisfactory", "insufficient", "no_response"]);
export const sarSource = pgEnum("sar_source", [
  "analyst",
  "branch_staff",
  "customer_service",
  "other_team",
]);
export const sarStatus = pgEnum("sar_status", [
  "draft",
  "queued",
  "assigned",
  "opened",
  "discarded",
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
    // Home or registered office address, filled by the link data pass; the country is `country`.
    addressLine: text(),
    postalCode: text(),
    city: text(),
    createdAt: createdAt(),
  },
  (t) => [
    check("customers_country_iso", sql`${t.country} ~ '^[A-Z]{2}$'`),
    check("customers_expected_volume_non_negative", sql`${t.expectedMonthlyVolume} >= 0`),
    check(
      "customers_address_complete",
      sql`num_nonnulls(${t.addressLine}, ${t.postalCode}, ${t.city}) IN (0, 3)`,
    ),
  ],
);

// People behind business customers, such as directors and owners; one row per person.
export const relatedParties = pgTable(
  "related_parties",
  {
    id: id(),
    name: text().notNull(),
    birthDate: date({ mode: "string" }).notNull(),
    country: char({ length: 2 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("related_parties_person_key").on(t.name, t.birthDate),
    check("related_parties_country_iso", sql`${t.country} ~ '^[A-Z]{2}$'`),
  ],
);

// The role a related party holds at a customer.
export const customerRelatedParties = pgTable(
  "customer_related_parties",
  {
    customerId: bigint({ mode: "number" })
      .notNull()
      .references(() => customers.id),
    relatedPartyId: bigint({ mode: "number" })
      .notNull()
      .references(() => relatedParties.id),
    role: relatedPartyRole().notNull(),
  },
  (t) => [
    primaryKey({
      name: "customer_related_parties_pkey",
      columns: [t.customerId, t.relatedPartyId, t.role],
    }),
    index("customer_related_parties_party_idx").on(t.relatedPartyId),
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

// Staff who use the workbench; there is no public sign-up.
export const users = pgTable(
  "users",
  {
    id: id(),
    email: text().notNull(),
    name: text().notNull(),
    passwordHash: text().notNull(),
    role: userRole().notNull(),
    isActive: boolean().notNull().default(true),
    lastLoginAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("users_email_key").on(t.email),
    check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
  ],
);

// Refresh tokens are stored only as SHA-256 hashes. Each login starts a family; every refresh
// revokes the used token and links it to its replacement, so reuse of an old token is detectable.
export const refreshTokens = pgTable(
  "refresh_tokens",
  {
    id: id(),
    userId: bigint({ mode: "number" })
      .notNull()
      .references(() => users.id),
    tokenHash: text().notNull(),
    familyId: uuid().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
    replacedById: bigint({ mode: "number" }).references((): AnyPgColumn => refreshTokens.id),
    createdAt: createdAt(),
  },
  (t) => [
    unique("refresh_tokens_token_hash_key").on(t.tokenHash),
    index("refresh_tokens_user_id_idx").on(t.userId),
    index("refresh_tokens_family_id_idx").on(t.familyId),
  ],
);

// Append-only record of every state-changing action; a trigger rejects UPDATE and DELETE.
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    // Empty for actions without an authenticated user, such as a failed login.
    actorId: bigint({ mode: "number" }).references(() => users.id),
    action: text().notNull(),
    entityType: text().notNull(),
    entityId: text(),
    before: jsonb(),
    after: jsonb(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_log_entity_idx").on(t.entityType, t.entityId),
    index("audit_log_actor_id_idx").on(t.actorId),
    index("audit_log_at_idx").on(t.at),
  ],
);

// Detection rules. Logic lives in code (rules-engine/rules); thresholds live here as versioned params.
export const rules = pgTable(
  "rules",
  {
    id: id(),
    code: text().notNull(),
    name: text().notNull(),
    typology: typology().notNull(),
    description: text().notNull(),
    severity: ruleSeverity().notNull(),
    params: jsonb().notNull(),
    enabled: boolean().notNull().default(true),
    version: smallint().notNull().default(1),
    createdAt: createdAt(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("rules_code_key").on(t.code),
    check("rules_version_positive", sql`${t.version} > 0`),
  ],
);

// Every parameter set a rule has had, written once; a trigger rejects UPDATE and DELETE.
export const ruleVersions = pgTable(
  "rule_versions",
  {
    ruleId: bigint({ mode: "number" })
      .notNull()
      .references(() => rules.id),
    version: smallint().notNull(),
    params: jsonb().notNull(),
    reason: text().notNull(),
    // Empty for the parameters a rule was created with.
    changedById: bigint({ mode: "number" }).references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ name: "rule_versions_pkey", columns: [t.ruleId, t.version] }),
    check("rule_versions_version_positive", sql`${t.version} > 0`),
  ],
);

// One execution of the engine over a time window.
export const ruleRuns = pgTable(
  "rule_runs",
  {
    id: id(),
    status: ruleRunStatus().notNull().default("running"),
    windowStart: timestamp({ withTimezone: true }).notNull(),
    windowEnd: timestamp({ withTimezone: true }).notNull(),
    triggeredById: bigint({ mode: "number" }).references(() => users.id),
    alertsCreated: bigint({ mode: "number" }).notNull().default(0),
    error: text(),
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp({ withTimezone: true }),
  },
  (t) => [check("rule_runs_window_order", sql`${t.windowStart} < ${t.windowEnd}`)],
);

// A rule hit for one customer, with the evidence that explains why it fired.
export const alerts = pgTable(
  "alerts",
  {
    id: id(),
    ruleId: bigint({ mode: "number" })
      .notNull()
      .references(() => rules.id),
    ruleVersion: smallint().notNull(),
    runId: bigint({ mode: "number" })
      .notNull()
      .references(() => ruleRuns.id),
    customerId: bigint({ mode: "number" })
      .notNull()
      .references(() => customers.id),
    score: smallint().notNull(),
    status: alertStatus().notNull().default("open"),
    assigneeId: bigint({ mode: "number" }).references(() => users.id),
    // Rule-specific identity of the suspicious activity, so a re-run never duplicates an alert.
    dedupeKey: text().notNull(),
    periodStart: timestamp({ withTimezone: true }).notNull(),
    periodEnd: timestamp({ withTimezone: true }).notNull(),
    evidence: jsonb().notNull(),
    // Filled together when an analyst closes the alert as a false positive.
    closedReason: alertCloseReason(),
    closedNote: text(),
    closedById: bigint({ mode: "number" }).references(() => users.id),
    closedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("alerts_dedupe_key").on(t.dedupeKey),
    index("alerts_status_score_idx").on(t.status, t.score),
    index("alerts_customer_id_idx").on(t.customerId),
    index("alerts_rule_id_idx").on(t.ruleId),
    check("alerts_score_range", sql`${t.score} BETWEEN 0 AND 100`),
    check("alerts_period_order", sql`${t.periodStart} <= ${t.periodEnd}`),
    check(
      "alerts_closure_complete",
      sql`num_nonnulls(${t.closedReason}, ${t.closedNote}, ${t.closedById}, ${t.closedAt}) IN (0, 4)`,
    ),
    index("alerts_assignee_id_idx").on(t.assigneeId),
  ],
);

// The transactions an alert points to.
export const alertTransactions = pgTable(
  "alert_transactions",
  {
    alertId: bigint({ mode: "number" })
      .notNull()
      .references(() => alerts.id),
    transactionId: bigint({ mode: "number" })
      .notNull()
      .references(() => transactions.id),
  },
  (t) => [
    primaryKey({ name: "alert_transactions_pkey", columns: [t.alertId, t.transactionId] }),
    index("alert_transactions_transaction_id_idx").on(t.transactionId),
  ],
);

// An investigation of one customer, owned by the analyst who opened it.
export const cases = pgTable(
  "cases",
  {
    id: id(),
    customerId: bigint({ mode: "number" })
      .notNull()
      .references(() => customers.id),
    status: caseStatus().notNull().default("open"),
    priority: casePriority().notNull(),
    assigneeId: bigint({ mode: "number" })
      .notNull()
      .references(() => users.id),
    openedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    slaDueAt: timestamp({ withTimezone: true }).notNull(),
    // The alert a case was opened from, which also names it; empty for cases opened from a SAR.
    originAlertId: bigint({ mode: "number" }).references(() => alerts.id),
    createdAt: createdAt(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("cases_origin_alert_id_key").on(t.originAlertId),
    // A customer has at most one case that is not closed.
    uniqueIndex("cases_one_open_per_customer")
      .on(t.customerId)
      .where(sql`${t.status} NOT IN ('closed_reviewed', 'closed_escalated')`),
    index("cases_customer_id_idx").on(t.customerId),
    index("cases_assignee_id_idx").on(t.assigneeId),
    index("cases_status_sla_idx").on(t.status, t.slaDueAt),
    check("cases_sla_after_opening", sql`${t.slaDueAt} > ${t.openedAt}`),
  ],
);

// The alerts under investigation; an alert belongs to at most one case.
export const caseAlerts = pgTable(
  "case_alerts",
  {
    caseId: bigint({ mode: "number" })
      .notNull()
      .references(() => cases.id),
    alertId: bigint({ mode: "number" })
      .notNull()
      .references(() => alerts.id),
  },
  (t) => [
    primaryKey({ name: "case_alerts_pkey", columns: [t.caseId, t.alertId] }),
    unique("case_alerts_alert_id_key").on(t.alertId),
  ],
);

export const caseNotes = pgTable(
  "case_notes",
  {
    id: id(),
    caseId: bigint({ mode: "number" })
      .notNull()
      .references(() => cases.id),
    authorId: bigint({ mode: "number" })
      .notNull()
      .references(() => users.id),
    body: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("case_notes_case_id_idx").on(t.caseId)],
);

// A request for information to the customer. Its stage is derived from these dates, never stored.
export const rfis = pgTable(
  "rfis",
  {
    id: id(),
    caseId: bigint({ mode: "number" })
      .notNull()
      .references(() => cases.id),
    sentById: bigint({ mode: "number" })
      .notNull()
      .references(() => users.id),
    questions: text().notNull(),
    sentAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    dueAt: timestamp({ withTimezone: true }).notNull(),
    firstReminderAt: timestamp({ withTimezone: true }),
    finalReminderAt: timestamp({ withTimezone: true }),
    response: text(),
    respondedAt: timestamp({ withTimezone: true }),
    // True when the reply came from the demo control instead of being typed in.
    responseSimulated: boolean().notNull().default(false),
    outcome: rfiOutcome(),
    decisionComment: text(),
    decidedById: bigint({ mode: "number" }).references(() => users.id),
    decidedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("rfis_case_id_idx").on(t.caseId),
    // A case waits on at most one RFI at a time.
    uniqueIndex("rfis_one_open_per_case")
      .on(t.caseId)
      .where(sql`${t.outcome} IS NULL`),
    check("rfis_due_after_sent", sql`${t.dueAt} > ${t.sentAt}`),
    check("rfis_response_complete", sql`num_nonnulls(${t.response}, ${t.respondedAt}) IN (0, 2)`),
    check(
      "rfis_decision_complete",
      sql`num_nonnulls(${t.outcome}, ${t.decisionComment}, ${t.decidedById}, ${t.decidedAt}) IN (0, 4)`,
    ),
    // "No response" is only possible without a reply; the other outcomes require one.
    check(
      "rfis_outcome_matches_response",
      sql`${t.outcome} IS NULL OR (${t.outcome} = 'no_response') = (${t.response} IS NULL)`,
    ),
  ],
);

// An internal suspicious activity report: filed once, then investigated as a case.
export const sars = pgTable(
  "sars",
  {
    id: id(),
    customerId: bigint({ mode: "number" })
      .notNull()
      .references(() => customers.id),
    source: sarSource().notNull(),
    status: sarStatus().notNull().default("draft"),
    priority: casePriority().notNull().default("medium"),
    summary: text().notNull().default(""),
    who: text().notNull().default(""),
    locations: text().notNull().default(""),
    reason: text().notNull().default(""),
    activity: text().notNull().default(""),
    timing: text().notNull().default(""),
    method: text().notNull().default(""),
    // Empty only for loaded demo referrals, which no staff member typed.
    authorId: bigint({ mode: "number" }).references(() => users.id),
    assigneeId: bigint({ mode: "number" }).references(() => users.id),
    caseId: bigint({ mode: "number" }).references(() => cases.id),
    // Identifies a loaded demo referral, so loading again adds nothing.
    referralKey: text(),
    submittedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("sars_referral_key").on(t.referralKey),
    index("sars_status_priority_idx").on(t.status, t.priority, t.submittedAt),
    index("sars_customer_id_idx").on(t.customerId),
    index("sars_assignee_id_idx").on(t.assigneeId),
    index("sars_author_id_idx").on(t.authorId),
    index("sars_case_id_idx").on(t.caseId),
    check(
      "sars_author_unless_loaded",
      sql`${t.authorId} IS NOT NULL OR ${t.referralKey} IS NOT NULL`,
    ),
    check(
      "sars_submitted_complete",
      sql`${t.status} IN ('draft', 'discarded') OR (${t.submittedAt} IS NOT NULL AND ${t.summary} <> '' AND ${t.who} <> '' AND ${t.locations} <> '' AND ${t.reason} <> '')`,
    ),
    check(
      "sars_assignee_matches_status",
      sql`(${t.status} IN ('assigned', 'opened')) = (${t.assigneeId} IS NOT NULL)`,
    ),
    check("sars_case_matches_status", sql`(${t.status} = 'opened') = (${t.caseId} IS NOT NULL)`),
  ],
);

// The alerts a SAR was raised from.
export const sarAlerts = pgTable(
  "sar_alerts",
  {
    sarId: bigint({ mode: "number" })
      .notNull()
      .references(() => sars.id),
    alertId: bigint({ mode: "number" })
      .notNull()
      .references(() => alerts.id),
  },
  (t) => [
    primaryKey({ name: "sar_alerts_pkey", columns: [t.sarId, t.alertId] }),
    index("sar_alerts_alert_id_idx").on(t.alertId),
  ],
);

// The owner's working investigation of a case, saved step by step.
export const caseInvestigations = pgTable(
  "case_investigations",
  {
    caseId: bigint({ mode: "number" })
      .primaryKey()
      .references(() => cases.id),
    sarSummary: text().notNull().default(""),
    periodFrom: date(),
    periodTo: date(),
    analysis: text().notNull().default(""),
    outcome: investigationOutcome(),
    rationale: text().notNull().default(""),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "case_investigations_period",
      sql`num_nonnulls(${t.periodFrom}, ${t.periodTo}) IN (0, 2) AND ${t.periodFrom} <= ${t.periodTo}`,
    ),
  ],
);

// A red flag the owner confirmed or dismissed; undecided suggestions are never stored.
export const caseRedFlags = pgTable(
  "case_red_flags",
  {
    caseId: bigint({ mode: "number" })
      .notNull()
      .references(() => cases.id),
    code: text().notNull(),
    origin: redFlagOrigin().notNull(),
    decision: redFlagDecision().notNull(),
    // What the check had found when the flag was decided.
    evidence: text(),
    decidedById: bigint({ mode: "number" })
      .notNull()
      .references(() => users.id),
    decidedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "case_red_flags_pkey", columns: [t.caseId, t.code] })],
);

// Each submission to QA as it was sent; a trigger rejects UPDATE and DELETE.
export const caseSubmissions = pgTable(
  "case_submissions",
  {
    id: id(),
    caseId: bigint({ mode: "number" })
      .notNull()
      .references(() => cases.id),
    version: smallint().notNull(),
    submittedById: bigint({ mode: "number" })
      .notNull()
      .references(() => users.id),
    submittedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    outcome: investigationOutcome().notNull(),
    snapshot: jsonb().notNull(),
  },
  (t) => [
    unique("case_submissions_case_version_key").on(t.caseId, t.version),
    check("case_submissions_version_positive", sql`${t.version} > 0`),
  ],
);

// One QA decision per submission, as read-only as the submission itself.
export const qaReviews = pgTable(
  "qa_reviews",
  {
    id: id(),
    submissionId: bigint({ mode: "number" })
      .notNull()
      .references(() => caseSubmissions.id),
    reviewerId: bigint({ mode: "number" })
      .notNull()
      .references(() => users.id),
    result: qaResult().notNull(),
    checklist: jsonb().notNull(),
    reasons: text().array().notNull(),
    comment: text().notNull(),
    reviewedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("qa_reviews_submission_key").on(t.submissionId),
    check(
      "qa_reviews_return_explained",
      sql`${t.result} = 'approved' OR (cardinality(${t.reasons}) > 0 AND ${t.comment} <> '')`,
    ),
  ],
);
