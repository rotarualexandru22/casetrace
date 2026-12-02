import { alertListQuerySchema } from "@casetrace/shared";
import type { RequestHandler } from "express";
import type { AppContext } from "../../types/app-context.js";
import { parseIdParam } from "../../utils/params.js";
import { getAlertDetail, getAlertPage } from "./alert-service.js";

// Validates request input and turns service results into responses.
export function createAlertController(ctx: AppContext) {
  const list: RequestHandler = async (req, res) => {
    res.json(await getAlertPage(ctx, alertListQuerySchema.parse(req.query)));
  };

  const detail: RequestHandler = async (req, res) => {
    res.json(await getAlertDetail(ctx, parseIdParam(req.params.alertId)));
  };

  return { list, detail };
}
