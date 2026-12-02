import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from "@casetrace/shared";
import type { Request } from "express";
import { describe, expect, it } from "vitest";
import { clientIp } from "./client-ip.js";

const secret = "s".repeat(40);

function fakeRequest(headers: Record<string, string>): Request {
  return { ip: "10.0.0.1", get: (name: string) => headers[name] } as unknown as Request;
}

const forwarded = (given: string, ip: string) =>
  fakeRequest({ [PROXY_SECRET_HEADER]: given, [PROXY_CLIENT_IP_HEADER]: ip });

describe("clientIp", () => {
  it("trusts the forwarded address from the proxy", () => {
    expect(clientIp(forwarded(secret, "203.0.113.9"), secret)).toBe("203.0.113.9");
  });

  it("ignores it with a wrong secret, no configured secret or a malformed address", () => {
    expect(clientIp(forwarded("x".repeat(40), "203.0.113.9"), secret)).toBe("10.0.0.1");
    expect(clientIp(forwarded(secret, "203.0.113.9"), undefined)).toBe("10.0.0.1");
    expect(clientIp(forwarded(secret, "not-an-ip"), secret)).toBe("10.0.0.1");
  });
});
