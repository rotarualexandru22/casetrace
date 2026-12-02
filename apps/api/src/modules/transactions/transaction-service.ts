import type { Paginated, Transaction, TransactionListQuery } from "@casetrace/shared";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { toPage } from "../../utils/pagination.js";
import { customerExists } from "../customers/customer-repository.js";
import { listCustomerTransactions } from "./transaction-repository.js";

export async function getCustomerTransactions(
  ctx: AppContext,
  customerId: number,
  query: TransactionListQuery,
): Promise<Paginated<Transaction>> {
  if (!(await customerExists(ctx.db, customerId))) {
    throw HttpError.notFound("Customer not found.");
  }
  const { rows, total } = await listCustomerTransactions(ctx.db, customerId, query);
  const data = rows.map((r): Transaction => ({
    id: r.id,
    accountId: r.accountId,
    direction: r.direction,
    amount: r.amount,
    currency: r.currency,
    channel: r.channel,
    reference: r.reference,
    bookedAt: r.bookedAt.toISOString(),
    counterparty:
      r.counterpartyId === null ||
      r.counterpartyName === null ||
      r.counterpartyCountry === null ||
      r.counterpartyType === null
        ? null
        : {
            id: r.counterpartyId,
            name: r.counterpartyName,
            country: r.counterpartyCountry,
            type: r.counterpartyType,
          },
  }));
  return toPage(data, total, query);
}
