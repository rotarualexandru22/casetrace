import type { Request, RequestHandler } from "express";
import { ACCESS_COOKIE } from "../modules/auth/cookies.js";
import { verifyAccessToken } from "../modules/auth/tokens.js";
import { findActiveSessionUser } from "../modules/users/user-repository.js";
import type { AppContext } from "../types/app-context.js";
import { HttpError } from "../utils/http-error.js";

// Takes the access token from the cookie, or from an Authorization: Bearer header for API clients.
function readAccessToken(req: Request): string | undefined {
  const cookie: unknown = req.cookies?.[ACCESS_COOKIE];
  if (typeof cookie === "string" && cookie.length > 0) return cookie;
  const header = req.get("authorization");
  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined;
}

// Rejects requests without a valid token and loads the current user, so deactivation applies at once.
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

    const user = await findActiveSessionUser(ctx.db, verified.claims.userId);
    if (!user) throw HttpError.unauthorized("Invalid session.", "invalid_token");

    res.locals.user = user;
    next();
  };
}
