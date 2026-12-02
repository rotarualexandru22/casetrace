import { customerListQuerySchema } from "@casetrace/shared";
import type { RequestHandler } from "express";
import type { AppContext } from "../../types/app-context.js";
import { parseIdParam } from "../../utils/params.js";
import { getCustomerDetail, getCustomerPage } from "./customer-service.js";

// Validates request input and turns service results into responses.
export function createCustomerController(ctx: AppContext) {
  const list: RequestHandler = async (req, res) => {
    const query = customerListQuerySchema.parse(req.query);
    res.json(await getCustomerPage(ctx, query));
  };

  const detail: RequestHandler = async (req, res) => {
    res.json(await getCustomerDetail(ctx, parseIdParam(req.params.customerId)));
  };

  return { list, detail };
}
