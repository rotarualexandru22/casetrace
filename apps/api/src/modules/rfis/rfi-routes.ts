import { Router } from "express";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createRfiController } from "./rfi-controller.js";

// /api/cases/:caseId/rfis: mounted behind the case router's authentication.
export function createRfiRouter(ctx: AppContext): Router {
  const controller = createRfiController(ctx);
  const router = Router({ mergeParams: true });
  const analyst = requireRole("analyst");

  router.post("/", analyst, controller.send);
  router.get("/:rfiId/activity", controller.activity);
  router.post("/:rfiId/reminders", analyst, controller.reminder);
  router.post("/:rfiId/response", analyst, controller.response);
  router.post("/:rfiId/decision", analyst, controller.decision);
  // Demo controls that stand in for the customer and for the passing of time.
  router.post("/:rfiId/simulate-reply", analyst, controller.simulate);
  router.post("/:rfiId/fast-forward", analyst, controller.fastForward);

  return router;
}
