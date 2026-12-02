import { transactionListQuerySchema } from "@casetrace/shared";
import type { RequestHandler } from "express";
import type { AppContext } from "../../types/app-context.js";
import { parseIdParam } from "../../utils/params.js";
import { getCustomerTransactions } from "./transaction-service.js";

// Validates request input and turns service results into responses.
export function createTransactionController(ctx: AppContext) {
  const listForCustomer: RequestHandler = async (req, res) => {
    const params = req.params as Record<string, string | undefined>;
    const customerId = parseIdParam(params.customerId);
    const query = transactionListQuerySchema.parse(req.query);
    res.json(await getCustomerTransactions(ctx, customerId, query));
  };

  return { listForCustomer };
}
