import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { accountRateLimiter } from "../../middleware/rate-limit.js";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createRuleController } from "./rule-controller.js";

export const RULE_ACTIONS_PER_MINUTE = 20;

// /api/rules: everyone signed in can list the rules; only admins tune, backtest and run them.
export function createRuleRouter(ctx: AppContext): Router {
  const controller = createRuleController(ctx);
  // The demo admin account is public, so saves and dry runs are capped to protect the database.
  const limit = (action: string) =>
    accountRateLimiter(
      RULE_ACTIONS_PER_MINUTE,
      `Too many ${action} in a short time. Wait a minute and try again.`,
      ctx.config.proxySharedSecret,
    );
  const router = Router();
  router.use(authenticate(ctx));

  router.get("/", controller.list);
  router.get("/runs", requireRole("admin"), controller.runs);
  router.post("/runs", requireRole("admin"), controller.run);
  router.get("/performance", requireRole("admin"), controller.performance);
  router.get("/:code", requireRole("admin"), controller.detail);
  router.put("/:code/params", requireRole("admin"), limit("saves"), controller.updateParams);
  router.post("/:code/dry-run", requireRole("admin"), limit("dry runs"), controller.dryRun);

  return router;
}
