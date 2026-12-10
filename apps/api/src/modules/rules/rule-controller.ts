import {
  dryRunRequestSchema,
  ruleRunRequestSchema,
  updateRuleParamsRequestSchema,
} from "@casetrace/shared";
import type { RequestHandler } from "express";
import { z } from "zod";
import { currentUser } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import {
  getRecentRuns,
  getRuleDetail,
  getRulePerformance,
  getRules,
  startDryRun,
  startRun,
  updateRuleParams,
} from "./rule-service.js";

const codeSchema = z.string().regex(/^[A-Z0-9_]{2,40}$/);

// Rule codes from the URL; anything malformed is "not found".
function ruleCode(value: unknown): string {
  const parsed = codeSchema.safeParse(value);
  if (!parsed.success) throw HttpError.notFound("Rule not found.");
  return parsed.data;
}

// Validates request input and turns service results into responses.
export function createRuleController(ctx: AppContext) {
  const list: RequestHandler = async (_req, res) => {
    res.json({ data: await getRules(ctx) });
  };

  const detail: RequestHandler = async (req, res) => {
    res.json(await getRuleDetail(ctx, ruleCode(req.params.code)));
  };

  const updateParams: RequestHandler = async (req, res) => {
    const code = ruleCode(req.params.code);
    const request = updateRuleParamsRequestSchema.parse(req.body ?? {});
    res.json(await updateRuleParams(ctx, code, request, currentUser(res).id));
  };

  const dryRun: RequestHandler = async (req, res) => {
    const code = ruleCode(req.params.code);
    const request = dryRunRequestSchema.parse(req.body ?? {});
    res.json(await startDryRun(ctx, code, request, currentUser(res).id));
  };

  const performance: RequestHandler = async (_req, res) => {
    res.json(await getRulePerformance(ctx));
  };

  const run: RequestHandler = async (req, res) => {
    const request = ruleRunRequestSchema.parse(req.body ?? {});
    res.status(201).json(await startRun(ctx, request, currentUser(res).id));
  };

  const runs: RequestHandler = async (_req, res) => {
    res.json({ data: await getRecentRuns(ctx) });
  };

  return { list, detail, updateParams, dryRun, performance, run, runs };
}
