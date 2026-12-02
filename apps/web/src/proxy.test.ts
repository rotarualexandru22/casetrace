import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from "@casetrace/shared";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

// The headers the rewritten request will carry to the API.
function forwarded(headers: Record<string, string>) {
  const response = proxy(new NextRequest("http://localhost:3000/api/auth/me", { headers }));
  return (name: string) => response.headers.get(`x-middleware-request-${name}`);
}

const spoofed = {
  "x-real-ip": "203.0.113.7",
  [PROXY_SECRET_HEADER]: "from-the-browser",
  [PROXY_CLIENT_IP_HEADER]: "198.51.100.1",
};

afterEach(() => vi.unstubAllEnvs());

describe("api proxy", () => {
  it("vouches for the address Vercel reports, replacing what the browser sent", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("API_ORIGIN", "https://api.invalid");
    vi.stubEnv("PROXY_SHARED_SECRET", "configured-secret");
    const header = forwarded(spoofed);
    expect(header(PROXY_SECRET_HEADER)).toBe("configured-secret");
    expect(header(PROXY_CLIENT_IP_HEADER)).toBe("203.0.113.7");
  });

  it("vouches for nothing outside Vercel", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("PROXY_SHARED_SECRET", "configured-secret");
    const header = forwarded(spoofed);
    expect(header(PROXY_SECRET_HEADER)).toBeNull();
    expect(header(PROXY_CLIENT_IP_HEADER)).toBeNull();
  });
});
