import { alertListQuerySchema, closeAlertRequestSchema } from "@casetrace/shared";
import type { RequestHandler } from "express";
import { currentUser } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { parseIdParam } from "../../utils/params.js";
import { getAlertDetail, getAlertPage } from "./alert-service.js";
import { assignAlert, openAlertAsCase, closeAlert, releaseAlert } from "./alert-triage-service.js";

// Validates request input and turns service results into responses.
export function createAlertController(ctx: AppContext) {
  const list: RequestHandler = async (req, res) => {
    const query = alertListQuerySchema.parse(req.query);
    res.json(await getAlertPage(ctx, query, currentUser(res).id));
  };

  const detail: RequestHandler = async (req, res) => {
    res.json(await getAlertDetail(ctx, parseIdParam(req.params.alertId)));
  };

  const assign: RequestHandler = async (req, res) => {
    res.json(await assignAlert(ctx, parseIdParam(req.params.alertId), currentUser(res).id));
  };

  const openCase: RequestHandler = async (req, res) => {
    res.json(await openAlertAsCase(ctx, parseIdParam(req.params.alertId), currentUser(res).id));
  };

  const release: RequestHandler = async (req, res) => {
    res.json(await releaseAlert(ctx, parseIdParam(req.params.alertId), currentUser(res).id));
  };

  const close: RequestHandler = async (req, res) => {
    const alertId = parseIdParam(req.params.alertId);
    const request = closeAlertRequestSchema.parse(req.body);
    res.json(await closeAlert(ctx, alertId, currentUser(res).id, request));
  };

  return { list, detail, assign, openCase, release, close };
}
