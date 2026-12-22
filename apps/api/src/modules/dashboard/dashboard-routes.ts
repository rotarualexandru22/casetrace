import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import type { AppContext } from "../../types/app-context.js";
import { createDashboardController } from "./dashboard-controller.js";

// /api/dashboard: workload and outcome figures from the live tables, for every signed-in role.
export function createDashboardRouter(ctx: AppContext): Router {
  const controller = createDashboardController(ctx);
  const router = Router();
  router.use(authenticate(ctx));

  router.get("/", controller.summary);
  router.get("/pulse", controller.pulse);

  return router;
}
