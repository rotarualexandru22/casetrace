import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRole } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { listUsers } from "./user-repository.js";

// /api/users: staff accounts, visible to admins only.
export function createUserRouter(ctx: AppContext): Router {
  const router = Router();

  router.get("/", authenticate(ctx), requireRole("admin"), async (_req, res) => {
    const rows = await listUsers(ctx.db);
    res.json({
      data: rows.map((u) => ({ ...u, lastLoginAt: u.lastLoginAt?.toISOString() ?? null })),
    });
  });

  return router;
}
