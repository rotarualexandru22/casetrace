import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { createUserController } from "./user-controller.js";

// /api/users: staff accounts, visible to admins only.
export function createUserRouter(ctx: AppContext): Router {
  const controller = createUserController(ctx);
  const router = Router();

  router.get("/", authenticate(ctx), requireRole("admin"), controller.list);

  return router;
}
