import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from "@casetrace/shared";
import type { Request } from "express";

// Compares secrets without leaking how many characters matched.
function matches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// The browser's address: taken from the web proxy only when it proves itself with the shared
// secret, otherwise the address Express sees.
export function clientIp(req: Request, proxySecret: string | undefined): string {
  const given = req.get(PROXY_SECRET_HEADER);
  const forwarded = req.get(PROXY_CLIENT_IP_HEADER);
  if (proxySecret && given && forwarded && matches(given, proxySecret) && isIP(forwarded)) {
    return forwarded;
  }
  return req.ip ?? "";
}
