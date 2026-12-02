import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import type { AppContext } from "../../types/app-context.js";
import { createAlertController } from "./alert-controller.js";

// /api/alerts: the alert queue and alert evidence, for every signed-in role.
export function createAlertRouter(ctx: AppContext): Router {
  const controller = createAlertController(ctx);
  const router = Router();
  router.use(authenticate(ctx));

  router.get("/", controller.list);
  router.get("/:alertId", controller.detail);

  return router;
}
