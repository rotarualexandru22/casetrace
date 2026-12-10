import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createSarController } from "./sar-controller.js";

// /api/sars: every signed-in role reads; analysts write and work SARs, admins record and assign them.
export function createSarRouter(ctx: AppContext): Router {
  const controller = createSarController(ctx);
  const router = Router();
  const analyst = requireRole("analyst");
  const writer = requireRole("analyst", "admin");
  router.use(authenticate(ctx));

  router.get("/", controller.list);
  router.post("/", writer, controller.create);
  router.post("/take-next", analyst, controller.takeNext);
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
