import { healthResponseSchema } from "@casetrace/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test/test-app.js";

describe("GET /health", () => {
  let t: TestApp;

  beforeAll(() => {
    t = createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it("returns 200 with a valid health body and security headers", async () => {
    const res = await request(t.app).get("/health");

    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(res.body)).toEqual({ status: "ok" });
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("returns the standard error body for unknown routes", async () => {
    const res = await request(t.app).get("/api/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });
});
