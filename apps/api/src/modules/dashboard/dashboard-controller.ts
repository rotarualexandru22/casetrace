import type { RequestHandler } from "express";
import type { AppContext } from "../../types/app-context.js";
import { getDashboard, getDashboardPulse } from "./dashboard-service.js";

// Turns the dashboard figures and its live pulse into responses.
export function createDashboardController(ctx: AppContext) {
  const summary: RequestHandler = async (_req, res) => {
    res.json(await getDashboard(ctx));
  };

  const pulse: RequestHandler = async (_req, res) => {
    res.json(await getDashboardPulse(ctx));
  };

  return { summary, pulse };
}
