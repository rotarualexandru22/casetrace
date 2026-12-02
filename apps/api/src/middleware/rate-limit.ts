import type { ErrorResponse } from "@casetrace/shared";
import { rateLimit } from "express-rate-limit";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

// Slows down password guessing: a fixed number of login attempts per client IP per 15 minutes.
export function loginRateLimiter(limit: number) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      const body: ErrorResponse = {
        error: { code: "rate_limited", message: "Too many login attempts. Try again later." },
      };
      res.status(429).json(body);
    },
  });
}
