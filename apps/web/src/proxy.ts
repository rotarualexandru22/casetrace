import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from "@casetrace/shared";
import { NextResponse, type NextRequest } from "next/server";

const LOCAL_API = "http://localhost:4000";

// The API address; Vercel must set it, and other production runs default to the local API.
function apiOrigin(): string | undefined {
  // The dev server never leaves this machine, even if the shell carries a hosted API_ORIGIN.
  if (process.env.NODE_ENV === "development") return LOCAL_API;
  return process.env.API_ORIGIN || (process.env.VERCEL ? undefined : LOCAL_API);
}

// Forwards /api/* to the API from the same origin, so the auth cookies stay first-party.
export function proxy(request: NextRequest) {
  const origin = apiOrigin();
  if (!origin) {
    return NextResponse.json(
      { error: { code: "proxy_unconfigured", message: "The API address is not configured." } },
      { status: 503 },
    );
  }

  // Never pass on proxy headers a browser sent itself.
  const headers = new Headers(request.headers);
  headers.delete(PROXY_SECRET_HEADER);
  headers.delete(PROXY_CLIENT_IP_HEADER);

  // Only Vercel overwrites the address headers; elsewhere a browser could choose them.
  const secret = process.env.VERCEL ? process.env.PROXY_SHARED_SECRET : undefined;
  const clientIp =
    request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0];
  if (secret && clientIp) {
    headers.set(PROXY_SECRET_HEADER, secret);
    headers.set(PROXY_CLIENT_IP_HEADER, clientIp.trim());
  }

  const target = new URL(`${request.nextUrl.pathname}${request.nextUrl.search}`, origin);
  return NextResponse.rewrite(target, { request: { headers } });
}

export const config = { matcher: "/api/:path*" };
