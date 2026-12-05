import { Router } from "express";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createInvestigationController } from "./investigation-controller.js";

// /api/cases/:caseId/investigation: mounted behind the case router's authentication.
export function createInvestigationRouter(ctx: AppContext): Router {
  const controller = createInvestigationController(ctx);
  const router = Router({ mergeParams: true });
  const analyst = requireRole("analyst");

  router.get("/", controller.view);
  router.put("/scope", analyst, controller.scope);
  router.put("/analysis", analyst, controller.analysis);
  router.put("/decision", analyst, controller.decision);
  router.put("/red-flags/:code", analyst, controller.redFlag);

  return router;
}
