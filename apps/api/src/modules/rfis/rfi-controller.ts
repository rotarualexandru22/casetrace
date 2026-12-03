import {
  rfiDecisionRequestSchema,
  rfiReminderRequestSchema,
  rfiResponseRequestSchema,
  sendRfiRequestSchema,
  simulateReplyRequestSchema,
} from "@casetrace/shared";
import type { Request, RequestHandler, Response } from "express";
import { currentUser } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { parseIdParam } from "../../utils/params.js";
import type { RfiTarget } from "./rfi-change.js";
import { fastForwardRfi, simulateReply } from "./rfi-demo-service.js";
import {
  decideRfi,
  getRfiActivity,
  recordReminder,
  recordResponse,
  sendRfi,
} from "./rfi-service.js";

// The case and RFI named in the URL, plus the signed-in user.
function targetOf(req: Request, res: Response): RfiTarget {
  return {
    caseId: parseIdParam(req.params.caseId),
    rfiId: parseIdParam(req.params.rfiId),
    userId: currentUser(res).id,
  };
}

// Validates request input and turns service results into responses.
export function createRfiController(ctx: AppContext) {
  const send: RequestHandler = async (req, res) => {
    const caseId = parseIdParam(req.params.caseId);
    const request = sendRfiRequestSchema.parse(req.body);
    res.status(201).json(await sendRfi(ctx, caseId, currentUser(res).id, request));
  };

  const activity: RequestHandler = async (req, res) => {
    res.json(await getRfiActivity(ctx, targetOf(req, res)));
  };

  const reminder: RequestHandler = async (req, res) => {
    const request = rfiReminderRequestSchema.parse(req.body);
    res.json(await recordReminder(ctx, targetOf(req, res), request));
  };

  const response: RequestHandler = async (req, res) => {
    const request = rfiResponseRequestSchema.parse(req.body);
    res.json(await recordResponse(ctx, targetOf(req, res), request));
  };

  const decision: RequestHandler = async (req, res) => {
    const request = rfiDecisionRequestSchema.parse(req.body);
    res.json(await decideRfi(ctx, targetOf(req, res), request));
  };

  const simulate: RequestHandler = async (req, res) => {
    const request = simulateReplyRequestSchema.parse(req.body);
    res.json(await simulateReply(ctx, targetOf(req, res), request));
  };

  const fastForward: RequestHandler = async (req, res) => {
    res.json(await fastForwardRfi(ctx, targetOf(req, res)));
  };

  return { send, activity, reminder, response, decision, simulate, fastForward };
}
