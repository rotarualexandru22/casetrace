import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { accountRateLimiter } from "../../middleware/rate-limit.js";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createSarController } from "./sar-controller.js";

export const SAR_TAKES_PER_MINUTE = 6;

// /api/sars: every signed-in role reads; analysts write and work SARs, admins record and assign them.
export function createSarRouter(ctx: AppContext): Router {
  const controller = createSarController(ctx);
  const router = Router();
  const analyst = requireRole("analyst");
  const writer = requireRole("analyst", "admin");
  router.use(authenticate(ctx));

  router.get("/", controller.list);
  router.post("/", writer, controller.create);
  // Each take may write new demo referrals, so a held-down button is turned away politely.
  const takeLimit = accountRateLimiter(
    SAR_TAKES_PER_MINUTE,
    "You are taking SARs faster than anyone can read them. Wait a minute, then take the next one.",
    ctx.config.proxySharedSecret,
  );
  router.post("/take-next", analyst, takeLimit, controller.takeNext);
  router.get("/:sarId", controller.detail);
  router.get("/:sarId/links", controller.links);
  router.put("/:sarId", writer, controller.save);
  router.post("/:sarId/discard", writer, controller.discard);
  router.post("/:sarId/alerts/:alertId/remove", writer, controller.removeAlert);
  router.post("/:sarId/submit", writer, controller.submit);
  router.post("/:sarId/take", analyst, controller.take);
  router.post("/:sarId/assign", requireRole("admin"), controller.assign);
  router.post("/:sarId/open-case", analyst, controller.openCase);

  return router;
}
