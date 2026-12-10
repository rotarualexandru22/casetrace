import type { RequestHandler } from "express";
import type { AppContext } from "../../types/app-context.js";
import { getDashboard } from "./dashboard-service.js";

// Turns the dashboard figures into a response.
export function createDashboardController(ctx: AppContext) {
  const summary: RequestHandler = async (_req, res) => {
    res.json(await getDashboard(ctx));
  };

  return { summary };
}
