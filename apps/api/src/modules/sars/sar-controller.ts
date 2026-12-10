import {
  assignSarRequestSchema,
  createSarRequestSchema,
  sarListQuerySchema,
  saveSarRequestSchema,
  submitSarRequestSchema,
} from "@casetrace/shared";
import type { RequestHandler } from "express";
import { currentUser } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { parseIdParam } from "../../utils/params.js";
import { assignSar, openCaseFromSar, takeNextSar, takeSar } from "./sar-assignment-service.js";
import {
  createDraft,
  discardDraft,
  removeDraftAlert,
  saveDraft,
  submitSar,
} from "./sar-draft-service.js";
import { getSarLinks } from "../links/link-service.js";
import { getSarDetail, getSarPage } from "./sar-service.js";

// Validates request input and turns service results into responses.
export function createSarController(ctx: AppContext) {
  const list: RequestHandler = async (req, res) => {
    const query = sarListQuerySchema.parse(req.query);
    res.json(await getSarPage(ctx, query, currentUser(res).id));
  };

  const detail: RequestHandler = async (req, res) => {
    res.json(await getSarDetail(ctx, parseIdParam(req.params.sarId), currentUser(res).id));
  };

  const create: RequestHandler = async (req, res) => {
    const request = createSarRequestSchema.parse(req.body);
    const { created, sar } = await createDraft(ctx, currentUser(res), request);
    res.status(created ? 201 : 200).json(sar);
  };

  const save: RequestHandler = async (req, res) => {
    const sarId = parseIdParam(req.params.sarId);
    const request = saveSarRequestSchema.parse(req.body);
    res.json(await saveDraft(ctx, sarId, currentUser(res).id, request));
  };

  const discard: RequestHandler = async (req, res) => {
    await discardDraft(ctx, parseIdParam(req.params.sarId), currentUser(res).id);
    res.status(204).end();
  };

  const removeAlert: RequestHandler = async (req, res) => {
    const sarId = parseIdParam(req.params.sarId);
    const alertId = parseIdParam(req.params.alertId);
    res.json(await removeDraftAlert(ctx, sarId, currentUser(res).id, alertId));
  };

  const submit: RequestHandler = async (req, res) => {
    const sarId = parseIdParam(req.params.sarId);
    const request = submitSarRequestSchema.parse(req.body);
    res.json(await submitSar(ctx, sarId, currentUser(res), request));
  };

  const take: RequestHandler = async (req, res) => {
    res.json(await takeSar(ctx, parseIdParam(req.params.sarId), currentUser(res).id));
  };

  const takeNext: RequestHandler = async (_req, res) => {
    res.json(await takeNextSar(ctx, currentUser(res).id));
  };

  const assign: RequestHandler = async (req, res) => {
    const sarId = parseIdParam(req.params.sarId);
    const { assigneeId } = assignSarRequestSchema.parse(req.body);
    res.json(await assignSar(ctx, sarId, currentUser(res).id, assigneeId));
  };

  const openCase: RequestHandler = async (req, res) => {
    res.json(await openCaseFromSar(ctx, parseIdParam(req.params.sarId), currentUser(res).id));
  };

  const links: RequestHandler = async (req, res) => {
    res.json(await getSarLinks(ctx, parseIdParam(req.params.sarId), currentUser(res).id));
  };

  return {
    list,
    detail,
    create,
    save,
    discard,
    removeAlert,
    submit,
    take,
    takeNext,
    assign,
    openCase,
    links,
  };
}
