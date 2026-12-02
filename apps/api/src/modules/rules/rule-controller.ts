import { ruleRunRequestSchema } from "@casetrace/shared";
import type { RequestHandler } from "express";
import { currentUser } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { getRecentRuns, getRules, startRun } from "./rule-service.js";

// Validates request input and turns service results into responses.
export function createRuleController(ctx: AppContext) {
  const list: RequestHandler = async (_req, res) => {
    res.json({ data: await getRules(ctx) });
  };

  const run: RequestHandler = async (req, res) => {
    const request = ruleRunRequestSchema.parse(req.body ?? {});
    res.status(201).json(await startRun(ctx, request, currentUser(res).id));
  };

  const runs: RequestHandler = async (_req, res) => {
    res.json({ data: await getRecentRuns(ctx) });
  };

  return { list, run, runs };
}
