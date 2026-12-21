import type { CasePriority, SarSource, Typology } from "@casetrace/shared";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, exists, inArray, like, notExists, notInArray } from "drizzle-orm";
import { DAY_MS } from "../../modules/cases/case-policy.js";
import { recordAudit } from "../../modules/audit/audit-service.js";
import { lockCustomer } from "../../modules/cases/case-repository.js";
import { getCustomerDetail } from "../../modules/customers/customer-service.js";
import { prefillSections } from "../../modules/sars/sar-prefill.js";
import { listRecentTransactions } from "../../modules/transactions/transaction-repository.js";
import { toTransaction } from "../../modules/transactions/transaction-service.js";
import type { AppContext } from "../../types/app-context.js";
import type { DbOrTx } from "../client.js";
import { alerts, cases, customers, sars, syntheticLabels } from "../schema.js";

type Database = Pick<AppContext, "db">;

interface Referral {
  key: string;
  source: Exclude<SarSource, "analyst">;
  priority: CasePriority;
  daysAgo: number;
  // The kind of customer to pick; ordinary customers have no injected pattern.
  typology: Typology | null;
  summary: string;
  reason: string;
}

// Invented demo referrals, worded as the observations a colleague would pass on.
export const DEMO_REFERRALS: Referral[] = [
  {
    key: "demo-1",
    source: "branch_staff",
    priority: "high",
    daysAgo: 6,
    typology: "structuring",
    summary: "Counter staff noticed repeated cash deposits of similar, large amounts.",
    reason: "The customer asked about reporting limits and splits deposits over several days.",
  },
  {
    key: "demo-2",
    source: "other_team",
    priority: "high",
    daysAgo: 5,
    typology: "pass_through",
    summary: "The fraud team saw incoming payments leaving the account within hours.",
    reason: "The account keeps almost no balance, which suggests it is used to move funds on.",
  },
  {
    key: "demo-3",
    source: "customer_service",
    priority: "medium",
    daysAgo: 4,
    typology: "funnel",
    summary: "A caller disputing a payment said they were asked to pay this account.",
    reason: "Many unrelated people appear to be paying into the same account.",
  },
  {
    key: "demo-4",
    source: "other_team",
    priority: "medium",
    daysAgo: 4,
    typology: "shell_company",
    summary: "A periodic review found a business with high turnover and little sign of operations.",
    reason: "No ordinary operating costs are visible while funds move abroad quickly.",
  },
  {
    key: "demo-5",
    source: "customer_service",
    priority: "medium",
    daysAgo: 3,
    typology: "p2p_crypto",
    summary: "The customer asked for a higher limit and mentioned trading with private buyers.",
    reason: "Many small payments from individuals are followed by transfers to exchanges.",
  },
  {
    key: "demo-6",
    source: "branch_staff",
    priority: "low",
    daysAgo: 2,
    typology: null,
    summary: "A branch colleague was unsure about the purpose of a recent visit and payments.",
    reason: "The explanation given at the counter was vague and should be checked.",
  },
  {
    key: "demo-7",
    source: "other_team",
    priority: "low",
    daysAgo: 1,
    typology: null,
    summary: "Onboarding refresh raised a question about the declared activity.",
    reason: "Recent account use may differ from what the customer declared.",
  },
];

// Whether the customer gained a SAR or a case since being picked.
async function isTaken(tx: DbOrTx, customerId: number): Promise<boolean> {
  const [sar] = await tx.select().from(sars).where(eq(sars.customerId, customerId)).limit(1);
  const [open] = await tx.select().from(cases).where(eq(cases.customerId, customerId)).limit(1);
  return Boolean(sar ?? open);
}

// A customer of the wanted kind with no SAR and no case yet, lowest id first; optionally only those with alerts.
async function pickCustomer(ctx: Database, typology: Typology | null, withAlerts = false) {
  const labelled = ctx.db
    .select({ id: syntheticLabels.customerId })
    .from(syntheticLabels)
    .where(typology ? eq(syntheticLabels.typology, typology) : undefined);
  const [row] = await ctx.db
    .select({ id: customers.id })
    .from(customers)
    .where(
      and(
        typology ? inArray(customers.id, labelled) : notInArray(customers.id, labelled),
        notExists(ctx.db.select().from(sars).where(eq(sars.customerId, customers.id))),
        notExists(ctx.db.select().from(cases).where(eq(cases.customerId, customers.id))),
        withAlerts
          ? exists(ctx.db.select().from(alerts).where(eq(alerts.customerId, customers.id)))
          : undefined,
      ),
    )
    .orderBy(asc(customers.id))
    .limit(1);
  return row?.id;
}

// Adds the demo referrals that are not there yet to the SAR queue; existing data is left alone.
export async function loadReferrals(ctx: Database, referrals = DEMO_REFERRALS): Promise<number> {
  const present = await ctx.db
    .select({ key: sars.referralKey })
    .from(sars)
    .where(
      inArray(
        sars.referralKey,
        referrals.map((r) => r.key),
      ),
    );
  const known = new Set(present.map((row) => row.key));
  let added = 0;
  for (const referral of referrals.filter((r) => !known.has(r.key))) {
    const customerId = await pickCustomer(ctx, referral.typology);
    if (customerId === undefined) continue;
    const submittedAt = new Date(Date.now() - referral.daysAgo * DAY_MS);
    if (await insertReferral(ctx, referral, customerId, referral.key, submittedAt)) added += 1;
  }
  return added;
}

// Queues one referral about the customer, unless a SAR or case reached them first; true when added.
async function insertReferral(
  ctx: Database,
  referral: Referral,
  customerId: number,
  key: string,
  submittedAt: Date,
): Promise<boolean> {
  const profile = await getCustomerDetail(ctx, customerId);
  const recent = await listRecentTransactions(ctx.db, customerId, 100);
  const { who, locations } = prefillSections(profile, recent.map(toTransaction), []);
  return ctx.db.transaction(async (tx) => {
    // The live demo may be in use, so the customer is checked again under its lock.
    await lockCustomer(tx, customerId);
    if (await isTaken(tx, customerId)) return false;
    const [row] = await tx
      .insert(sars)
      .values({
        customerId,
        source: referral.source,
        status: "queued",
        priority: referral.priority,
        summary: referral.summary,
        reason: referral.reason,
        who,
        locations,
        referralKey: key,
        submittedAt,
      })
      .onConflictDoNothing()
      .returning({ id: sars.id });
    if (!row) return false;
    await recordAudit(tx, {
      actorId: null,
      action: "sar.referral_loaded",
      entityType: "sar",
      entityId: row.id,
      after: { customerId, source: referral.source },
    });
    return true;
  });
}

// Keys of referrals written to keep the queue filled, apart from the fixed demo set.
export const REFILL_KEY_PREFIX = "refill-";

// Tops the SAR queue up to `minimum` with new referrals about customers with alerts, cycling the
// demo wordings; stops early when no suitable customer is left. Returns how many were added.
export async function refillQueue(ctx: Database, minimum: number): Promise<number> {
  const [queued] = await ctx.db.select({ n: count() }).from(sars).where(eq(sars.status, "queued"));
  const missing = minimum - (queued?.n ?? 0);
  if (missing <= 0) return 0;
  const [written] = await ctx.db
    .select({ n: count() })
    .from(sars)
    .where(like(sars.referralKey, `${REFILL_KEY_PREFIX}%`));
  let next = written?.n ?? 0;
  let added = 0;
  // Each wording is tried at most once per missing referral, so an exhausted kind is skipped.
  for (let tries = 0; added < missing && tries < missing * DEMO_REFERRALS.length; tries += 1) {
    const referral = DEMO_REFERRALS[next % DEMO_REFERRALS.length]!;
    next += 1;
    const customerId = await pickCustomer(ctx, referral.typology, true);
    if (customerId === undefined) continue;
    const key = `${REFILL_KEY_PREFIX}${randomUUID()}`;
    if (await insertReferral(ctx, referral, customerId, key, new Date())) added += 1;
  }
  return added;
}
