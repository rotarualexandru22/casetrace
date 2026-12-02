import { transactionListQuerySchema } from "@casetrace/shared";
import { Router } from "express";
import type { AppContext } from "../../types/app-context.js";
import { parseIdParam } from "../../utils/params.js";
import { getCustomerTransactions } from "./transaction-service.js";

// /api/customers/:customerId/transactions; mounted behind the customer router's authentication.
export function createTransactionRouter(ctx: AppContext): Router {
  const router = Router({ mergeParams: true });

  router.get("/", async (req, res) => {
    const params = req.params as Record<string, string | undefined>;
    const customerId = parseIdParam(params.customerId);
    const query = transactionListQuerySchema.parse(req.query);
    res.json(await getCustomerTransactions(ctx, customerId, query));
  });

  return router;
}
