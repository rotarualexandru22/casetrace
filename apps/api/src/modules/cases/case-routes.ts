import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createInvestigationRouter } from "../investigations/investigation-routes.js";
import { createRfiRouter } from "../rfis/rfi-routes.js";
import { createCaseController } from "./case-controller.js";

// /api/cases: every signed-in role reads cases; their analyst works them and QA reviews them.
export function createCaseRouter(ctx: AppContext): Router {
  const controller = createCaseController(ctx);
  const router = Router();
  const analyst = requireRole("analyst");
  router.use(authenticate(ctx));

  router.get("/", controller.list);
  router.get("/:caseId", controller.detail);
  router.get("/:caseId/transactions", controller.transactions);
  router.get("/:caseId/sars", controller.sars);
  router.get("/:caseId/submissions", controller.submissions);
  router.get("/:caseId/audit", controller.audit);
  router.get("/:caseId/links", controller.links);
  router.post("/:caseId/alerts", analyst, controller.addCaseAlerts);
  router.post("/:caseId/start", analyst, controller.start);
  router.post("/:caseId/priority", analyst, controller.priority);
  router.post("/:caseId/notes", analyst, controller.note);
  router.post("/:caseId/submit", analyst, controller.submit);
  router.post("/:caseId/review", requireRole("qa"), controller.review);
  router.use("/:caseId/investigation", createInvestigationRouter(ctx));
  router.use("/:caseId/rfis", createRfiRouter(ctx));

  return router;
}
