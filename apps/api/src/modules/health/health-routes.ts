import type { HealthResponse } from "@casetrace/shared";
import { Router } from "express";

export const healthRouter = Router();

// Liveness check used by Render and uptime monitors.
healthRouter.get("/", (_req, res) => {
  const body: HealthResponse = { status: "ok" };
  res.json(body);
});
