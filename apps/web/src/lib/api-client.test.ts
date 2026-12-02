import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiRequest, ApiError } from "./api-client";

const schema = z.object({ ok: z.boolean() });
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const denied = () => reply(401, { error: { code: "unauthenticated", message: "Sign in." } });

// Answers each call from the handler and records the paths asked for.
function stubFetch(handler: (path: string, count: number) => Response) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", (path: string) => {
    calls.push(path);
    return Promise.resolve(handler(path, calls.filter((item) => item === path).length));
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("apiRequest", () => {
  it("refreshes an expired session once and repeats the request", async () => {
    const calls = stubFetch((path, count) => {
      if (path === "/api/auth/refresh") return reply(200, {});
      return count === 1 ? denied() : reply(200, { ok: true });
    });
    await expect(apiRequest("/api/alerts", schema)).resolves.toEqual({ ok: true });
    expect(calls).toEqual(["/api/alerts", "/api/auth/refresh", "/api/alerts"]);
  });

  it("shares one refresh between requests that expire together", async () => {
    const calls = stubFetch((path, count) => {
      if (path === "/api/auth/refresh") return reply(200, {});
      return count === 1 ? denied() : reply(200, { ok: true });
    });
    await Promise.all([apiRequest("/api/a", schema), apiRequest("/api/b", schema)]);
    expect(calls.filter((path) => path === "/api/auth/refresh")).toHaveLength(1);
  });

  it("waits for another tab's cookies without refreshing again", async () => {
    vi.useFakeTimers();
    const calls = stubFetch((path, count) => {
      if (path === "/api/auth/refresh") {
        return reply(409, { error: { code: "refresh_in_progress", message: "Busy." } });
      }
      return count < 3 ? denied() : reply(200, { ok: true });
    });
    const result = apiRequest("/api/alerts", schema);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toEqual({ ok: true });
    expect(calls.filter((path) => path === "/api/auth/refresh")).toHaveLength(1);
    vi.useRealTimers();
  });

  it("gives up when the session has ended", async () => {
    stubFetch(() => denied());
    await expect(apiRequest("/api/alerts", schema)).rejects.toMatchObject({ status: 401 });
  });

  it("does not refresh a failed sign-in", async () => {
    const calls = stubFetch(() => denied());
    await expect(
      apiRequest("/api/auth/login", schema, { method: "POST", body: {} }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(calls).toEqual(["/api/auth/login"]);
  });

  it("explains a gateway page from a sleeping server", async () => {
    stubFetch(() => new Response("<html>", { status: 502 }));
    await expect(apiRequest("/api/alerts", schema)).rejects.toMatchObject({ code: "unavailable" });
  });
});
