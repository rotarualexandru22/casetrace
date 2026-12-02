import type { CookieOptions, Response } from "express";
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_SECONDS } from "./tokens.js";

export const ACCESS_COOKIE = "ct_access";
export const REFRESH_COOKIE = "ct_refresh";

// httpOnly keeps tokens away from JavaScript; the refresh cookie is only sent to /api/auth.
function cookieOptions(secure: boolean) {
  const base: CookieOptions = { httpOnly: true, secure };
  return {
    access: { ...base, sameSite: "lax", path: "/api", maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000 },
    refresh: {
      ...base,
      sameSite: "strict",
      path: "/api/auth",
      maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
    },
  } satisfies Record<string, CookieOptions>;
}

export function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
  secure: boolean,
): void {
  const options = cookieOptions(secure);
  res.cookie(ACCESS_COOKIE, tokens.accessToken, options.access);
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, options.refresh);
}

export function clearAuthCookies(res: Response, secure: boolean): void {
  const { access, refresh } = cookieOptions(secure);
  res.clearCookie(ACCESS_COOKIE, { ...access, maxAge: undefined });
  res.clearCookie(REFRESH_COOKIE, { ...refresh, maxAge: undefined });
}
