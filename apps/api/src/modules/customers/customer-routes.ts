import { customerListQuerySchema } from "@casetrace/shared";
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import type { AppContext } from "../../types/app-context.js";
import { parseIdParam } from "../../utils/params.js";
import { createTransactionRouter } from "../transactions/transaction-routes.js";
import { getCustomerDetail, getCustomerPage } from "./customer-service.js";

// /api/customers: read-only customer data for every signed-in role.
export function createCustomerRouter(ctx: AppContext): Router {
  const router = Router();
  router.use(authenticate(ctx));

  router.get("/", async (req, res) => {
    const query = customerListQuerySchema.parse(req.query);
    res.json(await getCustomerPage(ctx, query));
  });

  router.get("/:customerId", async (req, res) => {
    res.json(await getCustomerDetail(ctx, parseIdParam(req.params.customerId)));
  });

  router.use("/:customerId/transactions", createTransactionRouter(ctx));

  return router;
}
