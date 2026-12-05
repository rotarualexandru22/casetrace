import {
  decideRedFlagRequestSchema,
  redFlagCodeSchema,
  saveAnalysisRequestSchema,
  saveDecisionRequestSchema,
  saveScopeRequestSchema,
} from "@casetrace/shared";
import type { RequestHandler } from "express";
import { currentUser } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { parseIdParam } from "../../utils/params.js";
import { decideRedFlag, saveStep } from "./investigation-edit-service.js";
import { getInvestigation } from "./investigation-service.js";

// Validates request input and turns service results into responses.
export function createInvestigationController(ctx: AppContext) {
  const view: RequestHandler = async (req, res) => {
    res.json(await getInvestigation(ctx, parseIdParam(req.params.caseId)));
  };

  const scope: RequestHandler = async (req, res) => {
    const target = { caseId: parseIdParam(req.params.caseId), userId: currentUser(res).id };
    const { version, ...values } = saveScopeRequestSchema.parse(req.body);
    res.json(await saveStep(ctx, target, { step: "scope", version, values }));
  };

  const analysis: RequestHandler = async (req, res) => {
    const target = { caseId: parseIdParam(req.params.caseId), userId: currentUser(res).id };
    const { version, ...values } = saveAnalysisRequestSchema.parse(req.body);
    res.json(await saveStep(ctx, target, { step: "analysis", version, values }));
  };

  const decision: RequestHandler = async (req, res) => {
    const target = { caseId: parseIdParam(req.params.caseId), userId: currentUser(res).id };
    const { version, ...values } = saveDecisionRequestSchema.parse(req.body);
    res.json(await saveStep(ctx, target, { step: "decision", version, values }));
  };

  const redFlag: RequestHandler = async (req, res) => {
    const target = { caseId: parseIdParam(req.params.caseId), userId: currentUser(res).id };
    const code = redFlagCodeSchema.safeParse(req.params.code);
    if (!code.success) throw HttpError.notFound("Unknown red flag.");
    const request = decideRedFlagRequestSchema.parse(req.body);
    res.json(await decideRedFlag(ctx, target, code.data, request));
  };

  return { view, scope, analysis, decision, redFlag };
}
