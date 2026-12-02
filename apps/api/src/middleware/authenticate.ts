import type { Request, RequestHandler } from "express";
import { isSessionActive } from "../modules/auth/auth-repository.js";
import { ACCESS_COOKIE } from "../modules/auth/cookies.js";
import { verifyAccessToken } from "../modules/auth/tokens.js";
import { findActiveSessionUser } from "../modules/users/user-repository.js";
import type { AppContext } from "../types/app-context.js";
import { HttpError } from "../utils/http-error.js";

// An explicit Authorization: Bearer header wins; otherwise the browser's cookie is used.
function readAccessToken(req: Request): string | undefined {
  const header = req.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice("Bearer ".length);
  const cookie: unknown = req.cookies?.[ACCESS_COOKIE];
  return typeof cookie === "string" && cookie.length > 0 ? cookie : undefined;
}

// Rejects requests without a valid token, then checks in the database that the user is still
// active and the session was not ended, so logout and deactivation take effect immediately.
export function authenticate(ctx: AppContext): RequestHandler {
  return async (req, res, next) => {
    const token = readAccessToken(req);
    if (!token) throw HttpError.unauthorized();

    const verified = await verifyAccessToken(token, ctx.config.jwtAccessSecret);
    if (!verified.ok) {
      throw verified.reason === "expired"
        ? HttpError.unauthorized("Your session has expired.", "token_expired")
        : HttpError.unauthorized("Invalid session.", "invalid_token");
    }

    const [user, sessionActive] = await Promise.all([
      findActiveSessionUser(ctx.db, verified.claims.userId),
      isSessionActive(ctx.db, verified.claims.sessionId),
    ]);
    if (!user || !sessionActive) throw HttpError.unauthorized("Invalid session.", "invalid_token");

    res.locals.user = user;
    next();
  };
}
