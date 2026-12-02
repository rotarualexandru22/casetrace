import { Router } from "express";
import type { AppContext } from "../../types/app-context.js";
import { createTransactionController } from "./transaction-controller.js";

// /api/customers/:customerId/transactions; mounted behind the customer router's authentication.
export function createTransactionRouter(ctx: AppContext): Router {
  const controller = createTransactionController(ctx);
  const router = Router({ mergeParams: true });

  router.get("/", controller.listForCustomer);

  return router;
}
