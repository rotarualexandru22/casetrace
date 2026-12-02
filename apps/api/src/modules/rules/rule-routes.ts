import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createRuleController } from "./rule-controller.js";

// /api/rules: everyone signed in can read the rules; only admins run the engine and see runs.
export function createRuleRouter(ctx: AppContext): Router {
  const controller = createRuleController(ctx);
  const router = Router();
  router.use(authenticate(ctx));

  router.get("/", controller.list);
  router.get("/runs", requireRole("admin"), controller.runs);
  router.post("/runs", requireRole("admin"), controller.run);

  return router;
}
