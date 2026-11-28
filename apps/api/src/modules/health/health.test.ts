import { healthResponseSchema } from "@casetrace/shared";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";

describe("GET /health", () => {
  it("returns 200 with a valid health body", async () => {
    const res = await request(createApp()).get("/health");

    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(res.body)).toEqual({ status: "ok" });
  });
});
