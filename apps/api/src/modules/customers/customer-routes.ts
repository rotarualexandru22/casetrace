import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import type { AppContext } from "../../types/app-context.js";
import { createTransactionRouter } from "../transactions/transaction-routes.js";
import { createCustomerController } from "./customer-controller.js";

// /api/customers: read-only customer data for every signed-in role.
export function createCustomerRouter(ctx: AppContext): Router {
  const controller = createCustomerController(ctx);
  const router = Router();
  router.use(authenticate(ctx));

  router.get("/", controller.list);
  router.get("/:customerId", controller.detail);
  router.use("/:customerId/transactions", createTransactionRouter(ctx));

  return router;
}
