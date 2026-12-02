import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { loginRateLimiter } from "../../middleware/rate-limit.js";
import type { AppContext } from "../../types/app-context.js";
import { createAuthController } from "./auth-controller.js";

// /api/auth: login, refresh, logout and the current user. There is no sign-up endpoint.
export function createAuthRouter(ctx: AppContext): Router {
  const controller = createAuthController(ctx);
  const router = Router();

  const limiter = loginRateLimiter(ctx.config.loginRateLimit, ctx.config.proxySharedSecret);
  router.post("/login", ...limiter, controller.login);
  router.post("/refresh", controller.refresh);
  router.post("/logout", controller.logout);
  router.get("/me", authenticate(ctx), controller.me);

  return router;
}
