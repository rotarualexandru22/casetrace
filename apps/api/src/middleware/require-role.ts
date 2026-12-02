import type { SessionUser, UserRole } from "@casetrace/shared";
import type { RequestHandler, Response } from "express";
import { HttpError } from "../utils/http-error.js";

// The signed-in user; only valid after the authenticate middleware has run.
export function currentUser(res: Response): SessionUser {
  const user = res.locals.user;
  if (!user) throw HttpError.unauthorized();
  return user;
}

// Allows the request only for the listed roles: 401 when signed out, 403 for other roles.
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (_req, res, next) => {
    const user = currentUser(res);
    if (!roles.includes(user.role)) throw HttpError.forbidden();
    next();
  };
}
