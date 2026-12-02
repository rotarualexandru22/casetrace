import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from "@casetrace/shared";
import { NextResponse, type NextRequest } from "next/server";

// The API address; a local default applies everywhere except on Vercel, where it must be set.
function apiOrigin(): string | undefined {
  return process.env.API_ORIGIN || (process.env.VERCEL ? undefined : "http://localhost:4000");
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
