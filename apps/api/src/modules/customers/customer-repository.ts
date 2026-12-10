import type { CustomerListQuery } from "@casetrace/shared";
import { and, asc, count, eq, ilike, type SQL } from "drizzle-orm";
import type { DbOrTx } from "../../db/client.js";
import { accounts, customers } from "../../db/schema.js";
import { escapeLike, offsetFor } from "../../utils/pagination.js";

const summaryColumns = {
  id: customers.id,
  name: customers.name,
  type: customers.type,
  country: customers.country,
  riskRating: customers.riskRating,
  declaredActivity: customers.declaredActivity,
  expectedMonthlyVolume: customers.expectedMonthlyVolume,
  onboardedAt: customers.onboardedAt,
  addressLine: customers.addressLine,
  postalCode: customers.postalCode,
  city: customers.city,
};

// Builds the WHERE clause from the optional filters; every value is sent as a bind parameter.
function filters(query: CustomerListQuery): SQL | undefined {
  return and(
    query.search ? ilike(customers.name, `%${escapeLike(query.search)}%`) : undefined,
    query.country ? eq(customers.country, query.country) : undefined,
    query.type ? eq(customers.type, query.type) : undefined,
    query.riskRating ? eq(customers.riskRating, query.riskRating) : undefined,
  );
}

export async function listCustomers(db: DbOrTx, query: CustomerListQuery) {
  const where = filters(query);
  const [rows, [totals]] = await Promise.all([
    db
      .select(summaryColumns)
      .from(customers)
      .where(where)
      .orderBy(asc(customers.id))
      .limit(query.pageSize)
      .offset(offsetFor(query)),
    db.select({ total: count() }).from(customers).where(where),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

export async function findCustomer(db: DbOrTx, id: number) {
  const [customer] = await db
    .select(summaryColumns)
    .from(customers)
    .where(eq(customers.id, id))
    .limit(1);
  return customer;
}

export async function customerExists(db: DbOrTx, id: number): Promise<boolean> {
  const [row] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.id, id))
    .limit(1);
  return row !== undefined;
}

export function listAccounts(db: DbOrTx, customerId: number) {
  return db
    .select({
      id: accounts.id,
      iban: accounts.iban,
      currency: accounts.currency,
      status: accounts.status,
      openedAt: accounts.openedAt,
    })
    .from(accounts)
    .where(eq(accounts.customerId, customerId))
    .orderBy(asc(accounts.id));
}
