import { loginRequestSchema, type SessionResponse } from "@casetrace/shared";
import type { Request, RequestHandler } from "express";
import { currentUser } from "../../middleware/require-role.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { login, logout, refreshSession } from "./auth-service.js";
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from "./cookies.js";

// Reads the refresh token cookie, if the browser sent one.
function refreshCookie(req: Request): string | undefined {
  const value: unknown = req.cookies?.[REFRESH_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

// Arrow functions, so handlers keep working when passed to the router on their own.
export function createAuthController(ctx: AppContext) {
  const secure = ctx.config.isProduction;

  const handleLogin: RequestHandler = async (req, res) => {
    const input = loginRequestSchema.parse(req.body);
    const result = await login(ctx, input);
    setAuthCookies(res, result, secure);
    res.json({ user: result.user } satisfies SessionResponse);
  };

  const handleRefresh: RequestHandler = async (req, res) => {
    try {
      const result = await refreshSession(ctx, refreshCookie(req));
      setAuthCookies(res, result, secure);
      res.json({ user: result.user } satisfies SessionResponse);
    } catch (error) {
      // Only a definitively ended session clears cookies; a 409 or a server error keeps them.
      if (error instanceof HttpError && error.status === 401) clearAuthCookies(res, secure);
      throw error;
    }
  };

  const handleLogout: RequestHandler = async (req, res) => {
    await logout(ctx, refreshCookie(req));
    clearAuthCookies(res, secure);
    res.status(204).end();
  };

  const handleMe: RequestHandler = (_req, res) => {
    res.json({ user: currentUser(res) } satisfies SessionResponse);
  };

  return { login: handleLogin, refresh: handleRefresh, logout: handleLogout, me: handleMe };
}
