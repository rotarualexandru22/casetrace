import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import type { AppContext } from "../../types/app-context.js";
import { createReviewController } from "./review-controller.js";

// /api/reviews: the cases waiting for a QA decision. Decisions are made on the case itself.
export function createReviewRouter(ctx: AppContext): Router {
  const controller = createReviewController(ctx);
  const router = Router();
  router.use(authenticate(ctx));

  router.get("/", controller.queue);

  return router;
}
