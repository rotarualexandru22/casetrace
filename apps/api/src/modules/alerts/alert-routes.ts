import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createAlertController } from "./alert-controller.js";

// /api/alerts: every signed-in role reads the queue and evidence; only analysts triage.
export function createAlertRouter(ctx: AppContext): Router {
  const controller = createAlertController(ctx);
  const router = Router();
  router.use(authenticate(ctx));

  router.get("/", controller.list);
  router.get("/:alertId", controller.detail);
  router.post("/:alertId/assign", requireRole("analyst"), controller.assign);
  router.post("/:alertId/open-case", requireRole("analyst"), controller.openCase);
  router.post("/:alertId/release", requireRole("analyst"), controller.release);
  router.post("/:alertId/close", requireRole("analyst"), controller.close);

  return router;
}
