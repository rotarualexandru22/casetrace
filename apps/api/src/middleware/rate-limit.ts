import type { ErrorResponse } from "@casetrace/shared";
import type { Request, RequestHandler } from "express";
import { ipKeyGenerator, rateLimit, type Options } from "express-rate-limit";
import { clientIp } from "./client-ip.js";

const FIFTEEN_MINUTES = 15 * 60 * 1000;
// Several people can share one IP (office, proxy), so the per-IP budget is larger.
const IP_LIMIT_MULTIPLIER = 5;

const limitedBody: ErrorResponse = {
  error: { code: "rate_limited", message: "Too many login attempts. Try again later." },
};

// Normalised email from the login body, so "A@x.com" and "a@x.com" share one budget.
function emailKey(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null || !("email" in body)) return undefined;
  return typeof body.email === "string" ? body.email.trim().toLowerCase() : undefined;
}

// Slows down password guessing per account and per client IP, within a 15-minute window.
export function loginRateLimiter(limitPerAccount: number, proxySecret?: string): RequestHandler[] {
  const ipKey = (req: Request) => ipKeyGenerator(clientIp(req, proxySecret));
  const common: Partial<Options> = {
    windowMs: FIFTEEN_MINUTES,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json(limitedBody);
    },
  };

  return [
    rateLimit({ ...common, limit: limitPerAccount * IP_LIMIT_MULTIPLIER, keyGenerator: ipKey }),
    rateLimit({
      ...common,
      limit: limitPerAccount,
      keyGenerator: (req) => (emailKey(req.body) ? `email:${emailKey(req.body)}` : ipKey(req)),
    }),
  ];
}

// Caps a costly signed-in action per account (and per IP as a backstop), within one minute.
export function accountRateLimiter(
  limitPerMinute: number,
  message: string,
  proxySecret?: string,
): RequestHandler[] {
  const common: Partial<Options> = {
    windowMs: 60 * 1000,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      const body: ErrorResponse = { error: { code: "rate_limited", message } };
      res.status(429).json(body);
    },
  };
  const ipKey = (req: Request) => ipKeyGenerator(clientIp(req, proxySecret));
  return [
    rateLimit({ ...common, limit: limitPerMinute * IP_LIMIT_MULTIPLIER, keyGenerator: ipKey }),
    rateLimit({
      ...common,
      limit: limitPerMinute,
      keyGenerator: (req, res) => {
        const user: unknown = res.locals.user;
        return typeof user === "object" && user !== null && "id" in user
          ? `user:${String(user.id)}`
          : ipKey(req);
      },
    }),
  ];
}
