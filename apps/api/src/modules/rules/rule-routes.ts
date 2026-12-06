import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createRuleController } from "./rule-controller.js";

// /api/rules: everyone signed in can list the rules; only admins tune, backtest and run them.
export function createRuleRouter(ctx: AppContext): Router {
  const controller = createRuleController(ctx);
  const router = Router();
  router.use(authenticate(ctx));

  router.get("/", controller.list);
  router.get("/runs", requireRole("admin"), controller.runs);
  router.post("/runs", requireRole("admin"), controller.run);
  router.get("/performance", requireRole("admin"), controller.performance);
  router.get("/:code", requireRole("admin"), controller.detail);
  router.put("/:code/params", requireRole("admin"), controller.updateParams);
  router.post("/:code/dry-run", requireRole("admin"), controller.dryRun);

  return router;
}
