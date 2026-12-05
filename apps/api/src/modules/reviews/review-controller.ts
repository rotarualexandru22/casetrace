import { reviewQueueQuerySchema } from "@casetrace/shared";
import type { RequestHandler } from "express";
import type { AppContext } from "../../types/app-context.js";
import { getReviewQueue } from "./submission-view-service.js";

// Validates request input and turns service results into responses.
export function createReviewController(ctx: AppContext) {
  const queue: RequestHandler = async (req, res) => {
    res.json(await getReviewQueue(ctx, reviewQueueQuerySchema.parse(req.query)));
  };

  return { queue };
}
