import type {
  CustomerDetail,
  CustomerListQuery,
  CustomerSummary,
  Paginated,
} from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { toPage } from "../../utils/pagination.js";
import { findCustomer, listAccounts, listCustomers } from "./customer-repository.js";

type CustomerRow = Omit<CustomerSummary, "onboardedAt" | "address"> & {
  onboardedAt: Date;
  addressLine: string | null;
  postalCode: string | null;
  city: string | null;
};

function toSummary({ addressLine, postalCode, city, ...row }: CustomerRow): CustomerSummary {
  const address =
    addressLine !== null && postalCode !== null && city !== null
      ? { line: addressLine, postalCode, city }
      : null;
  return { ...row, address, onboardedAt: row.onboardedAt.toISOString() };
}

export async function getCustomerPage(
  ctx: AppContext,
  query: CustomerListQuery,
): Promise<Paginated<CustomerSummary>> {
  const { rows, total } = await listCustomers(ctx.db, query);
  return toPage(rows.map(toSummary), total, query);
}

export async function getCustomerDetail(
  ctx: Pick<AppContext, "db">,
  id: number,
): Promise<CustomerDetail> {
  const customer = await findCustomer(ctx.db, id);
  if (!customer) throw HttpError.notFound("Customer not found.");
  const accounts = await listAccounts(ctx.db, id);
  return {
    ...toSummary(customer),
    accounts: accounts.map((a) => ({ ...a, openedAt: a.openedAt.toISOString() })),
  };
}
